<?php

/**
 * The test data of the step pack, made with the application's own classes.
 *
 * Run from the root of the application (the folder of `artisan`):
 *   php webship-test-setup.php users    the accounts below (made, or their password set again), each with the
 *                                       starting data the welcome form of a new account makes: the euro, an
 *                                       everyday account with an opening balance, a savings account and the cash
 *                                       wallet (made up)
 *   php webship-test-setup.php cancel   remove every account but the first one (the owner)
 *   php webship-test-setup.php counts   what the site holds, one line each, to compare runs
 *   php webship-test-setup.php tidy     remove what a stopped run left behind: everything named "Webship test ..."
 *
 * The password comes from the file WEBSHIP_TEST_PASSWORD_FILE names (only its owner reads it), never from the
 * command line. WEBSHIP_TEST_ACCOUNTS lists the accounts as handle:role,handle:role (default
 * administrator:owner,member:). Only made-up names and amounts.
 */

declare(strict_types=1);

use FireflyIII\Events\Security\System\NewUserRegistered;
use FireflyIII\Models\Account;
use FireflyIII\Models\AvailableBudget;
use FireflyIII\Models\Bill;
use FireflyIII\Models\BudgetLimit;
use FireflyIII\Models\Budget;
use FireflyIII\Models\Category;
use FireflyIII\Models\PiggyBank;
use FireflyIII\Models\Recurrence;
use FireflyIII\Models\Rule;
use FireflyIII\Models\RuleGroup;
use FireflyIII\Models\Tag;
use FireflyIII\Models\TransactionCurrency;
use FireflyIII\Models\TransactionGroup;
use FireflyIII\Models\TransactionJournal;
use FireflyIII\Notifications\Notifiables\OwnerNotifiable;
use FireflyIII\Repositories\Account\AccountRepositoryInterface;
use FireflyIII\Repositories\Currency\CurrencyRepositoryInterface;
use FireflyIII\Repositories\RuleGroup\RuleGroupRepositoryInterface;
use FireflyIII\Repositories\User\UserRepositoryInterface;
use FireflyIII\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

require __DIR__ . '/vendor/autoload.php';
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$command = $argv[1] ?? '';
const PREFIX = 'Webship test';

function password(): string
{
    $file = getenv('WEBSHIP_TEST_PASSWORD_FILE') ?: '';
    if ('' === $file || !is_readable($file)) {
        fwrite(STDERR, "Set WEBSHIP_TEST_PASSWORD_FILE to a file that holds the password.\n");
        exit(1);
    }

    return trim((string) file_get_contents($file));
}

/** @return array<string, string> handle => role ('' for none) */
function accounts(): array
{
    $list = getenv('WEBSHIP_TEST_ACCOUNTS') ?: 'administrator:owner,member:';
    $out  = [];
    foreach (array_filter(array_map('trim', explode(',', $list))) as $entry) {
        [$handle, $role] = array_pad(explode(':', $entry, 2), 2, '');
        $out[$handle] = $role;
    }

    return $out;
}

/** The starting data of a new account, the way the welcome form makes it, when it has no asset account yet. */
function startingData(User $user): void
{
    Auth::guard('web')->setUser($user);
    /** @var AccountRepositoryInterface $accounts */
    $accounts = app(AccountRepositoryInterface::class);
    $accounts->setUser($user);
    if ($accounts->count(config('firefly.accountTypesByIdentifier.asset')) > 0) {
        return;
    }
    /** @var CurrencyRepositoryInterface $currencies */
    $currencies = app(CurrencyRepositoryInterface::class);
    $currencies->setUser($user);
    $euro = $currencies->findByCode('EUR');
    $currencies->enable($euro);
    app('preferences')->setForUser($user, 'language', 'en_US');
    $start = Carbon::now()->startOfMonth();
    foreach ([
        ['Everyday account', 'defaultAsset', '1500'],
        ['Everyday account savings account', 'savingAsset', '500'],
        ['Cash wallet', 'cashWalletAsset', null],
    ] as [$name, $role, $balance]) {
        $accounts->store([
            'name'                 => $name,
            'iban'                 => null,
            'account_type_name'    => 'asset',
            'virtual_balance'      => 0,
            'account_type_id'      => null,
            'active'               => true,
            'account_role'         => $role,
            'opening_balance'      => $balance,
            'opening_balance_date' => null === $balance ? null : $start,
            'currency_id'          => $euro->id,
        ]);
    }
    $currencies->makePrimary($euro);
    app('preferences')->setForUser($user, 'frontpageAccounts', $accounts->getAccountsByType(['Asset account'])->pluck('id')->toArray());
    app('preferences')->setForUser($user, 'transaction_journal_optional_fields', [
        'interest_date' => true, 'book_date' => false, 'process_date' => false, 'due_date' => false, 'payment_date' => false,
        'invoice_date' => false, 'internal_reference' => false, 'notes' => true, 'attachments' => true,
    ]);
}

/**
 * What the site makes the first time an account records cash or opens its rules: the cash account and the rule group
 * "Default rules". Made here, so that a test run does not leave the site holding more than it found.
 */
function siteDefaults(User $user): void
{
    Auth::guard('web')->setUser($user);
    /** @var AccountRepositoryInterface $accounts */
    $accounts = app(AccountRepositoryInterface::class);
    $accounts->setUser($user);
    $accounts->getCashAccount();
    /** @var RuleGroupRepositoryInterface $groups */
    $groups = app(RuleGroupRepositoryInterface::class);
    $groups->setUser($user);
    if (0 === $groups->count()) {
        $groups->store(['title' => (string) trans('firefly.default_rule_group_name'), 'description' => (string) trans('firefly.default_rule_group_description'), 'active' => true]);
    }
}

function users(): void
{
    $password = password();
    /** @var UserRepositoryInterface $repository */
    $repository = app(UserRepositoryInterface::class);
    foreach (accounts() as $handle => $role) {
        $email = $handle . '@example.com';
        $user  = User::query()->where('email', $email)->first();
        if (null === $user) {
            $user = $repository->store(['blocked' => false, 'blocked_code' => null, 'email' => $email, 'role' => $role]);
            $user->password = Hash::make($password);
            $user->save();
            event(new NewUserRegistered(new OwnerNotifiable(), $user));
            $user->refresh();
        } else {
            $user->password = Hash::make($password);
            $user->blocked  = false;
            $user->save();
            if ('' !== $role && !$repository->hasRole($user, $role)) {
                $repository->attachRole($user, $role);
            }
        }
        startingData($user);
        siteDefaults($user);
        echo sprintf("%s: %s%s\n", $handle, $email, '' !== $role ? " ($role)" : '');
    }
}

function cancel(): void
{
    $first = User::query()->orderBy('id')->first();
    foreach (User::query()->where('id', '!=', $first?->id ?? 0)->get() as $user) {
        app(UserRepositoryInterface::class)->destroy($user);
        echo "removed: {$user->email}\n";
    }
}

/** What the site holds: the rows of each kind that are not deleted. */
function counts(): void
{
    $rows = [
        'users'        => User::query()->count(),
        'accounts'     => Account::query()->count(),
        'transactions' => TransactionJournal::query()->count(),
        'budgets'      => Budget::query()->count(),
        'categories'   => Category::query()->count(),
        'tags'         => Tag::query()->count(),
        'bills'        => Bill::query()->count(),
        'piggy banks'  => PiggyBank::query()->count(),
        'rule groups'  => RuleGroup::query()->count(),
        'rules'        => Rule::query()->count(),
        'recurring'    => Recurrence::query()->count(),
        'available'    => AvailableBudget::query()->count(),
        'planned'      => BudgetLimit::query()->whereHas('budget')->count(),
    ];
    foreach ($rows as $name => $count) {
        echo "$name: $count\n";
    }
}

/** Remove everything named "Webship test ..." (what a stopped run left behind), with the application's own deletes. */
function tidy(): void
{
    $like = PREFIX . '%';
    $n    = 0;
    foreach (TransactionJournal::query()->where('description', 'like', $like)->get() as $journal) {
        $group = $journal->transactionGroup;
        $journal->delete();
        if ($group instanceof TransactionGroup && 0 === $group->transactionJournals()->count()) {
            $group->delete();
        }
        ++$n;
    }
    foreach (TransactionGroup::query()->where('title', 'like', $like)->get() as $group) {
        foreach ($group->transactionJournals as $journal) {
            $journal->delete();
        }
        $group->delete();
        ++$n;
    }
    foreach ([Recurrence::class => 'title', Rule::class => 'title', RuleGroup::class => 'title', PiggyBank::class => 'name',
        Bill::class => 'name', Tag::class => 'tag', Category::class => 'name', Budget::class => 'name', Account::class => 'name'] as $model => $field) {
        foreach ($model::query()->where($field, 'like', $like)->get() as $item) {
            if ($item instanceof Account) {
                foreach ($item->transactions()->get() as $transaction) {
                    $journal = $transaction->transactionJournal;
                    if (null !== $journal) {
                        $journal->delete();
                    }
                }
            }
            $item->delete();
            ++$n;
        }
    }
    // The amount available in a period is kept by the site for an account that plans its budgets; it goes with the
    // last budget the account deletes. A budget removed here (not on its page) leaves it: remove it too.
    foreach (AvailableBudget::query()->get() as $available) {
        if (0 === Budget::query()->where('user_id', $available->user_id)->count()) {
            $available->delete();
            ++$n;
        }
    }
    echo "removed: $n\n";
}

match ($command) {
    'users'  => users(),
    'cancel' => cancel(),
    'counts' => counts(),
    'tidy'   => tidy(),
    default  => (function (): void {
        fwrite(STDERR, "Usage: php webship-test-setup.php users|cancel|counts|tidy\n");
        exit(1);
    })(),
};
