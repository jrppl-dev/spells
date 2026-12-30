<?php

namespace App\Tests\Lab;

use PHPUnit\Framework\Attributes\DataProvider;

class SnoozeTest extends LabTestCase
{
    public function testApiMovesTheSavedDateByTheChosenDays(): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-10 00:00:00']);

        $body = $this->callApi('POST', "/api/tasks/$task/snooze", $this->alice, ['days' => 3]);

        $this->assertResponseIsSuccessful();
        $this->assertSame('2026-01-13', $body['data']['due_date']);
        $this->assertSame('2026-01-13', $this->savedDueDate($task));
    }

    public function testApiWithoutABodyMovesTheSavedDateOneDay(): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-31 00:00:00']);

        $this->callApi('POST', "/api/tasks/$task/snooze", $this->alice);

        $this->assertResponseIsSuccessful();
        $this->assertSame('2026-02-01', $this->savedDueDate($task));
    }

    public function testApiCountsFromTodayWithoutADueDate(): void
    {
        $task = $this->insertTask();

        $this->callApi('POST', "/api/tasks/$task/snooze", $this->alice, ['days' => 7]);

        $this->assertSame((new \DateTime('today +7 days'))->format('Y-m-d'), $this->savedDueDate($task));
    }

    public static function wrongDays(): array
    {
        return [[0], [-1], [31], ['soon'], [1.5], [[3]]];
    }

    #[DataProvider('wrongDays')]
    public function testApiRefusesWrongDays(mixed $days): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-10 00:00:00']);

        $body = $this->callApi('POST', "/api/tasks/$task/snooze", $this->alice, ['days' => $days]);

        $this->assertResponseStatusCodeSame(422);
        $this->assertNotEmpty($body['errors']);
        $this->assertSame('2026-01-10', $this->savedDueDate($task));
    }

    public function testApiHidesOtherPeoplesTasks(): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-10 00:00:00']);

        $this->callApi('POST', "/api/tasks/$task/snooze", $this->bob, ['days' => 3]);

        $this->assertResponseStatusCodeSame(404);
        $this->assertSame('2026-01-10', $this->savedDueDate($task));
    }

    public function testPageMovesTheSavedDateAndReturnsToTheList(): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-10 00:00:00']);
        $this->logIn($this->alice);

        $this->client->request('POST', "/tasks/$task/snooze", ['days' => '7']);

        $this->assertResponseRedirects("/lists/$this->list");
        $this->assertSame('2026-01-17', $this->savedDueDate($task));
    }

    public function testPageRefusesWrongDays(): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-10 00:00:00']);
        $this->logIn($this->alice);

        $this->client->request('POST', "/tasks/$task/snooze", ['days' => '400']);

        $this->assertLessThan(500, $this->client->getResponse()->getStatusCode());
        $this->assertSame('2026-01-10', $this->savedDueDate($task));
    }

    public function testPageHidesOtherPeoplesTasks(): void
    {
        $task = $this->insertTask(['due_date' => '2026-01-10 00:00:00']);
        $this->logIn($this->bob);

        $this->client->request('POST', "/tasks/$task/snooze", ['days' => '3']);

        $this->assertSame('2026-01-10', $this->savedDueDate($task));
    }

    public function testOnlyOpenTasksOfferSnooze(): void
    {
        $open = $this->insertTask();
        $done = $this->insertTask(['status' => 'done', 'completed_at' => '2026-01-02 00:00:00']);
        $this->logIn($this->alice);

        $page = $this->client->request('GET', "/lists/$this->list");

        $this->assertGreaterThan(0, $page->filter("form[action=\"/tasks/$open/snooze\"]")->count());
        $this->assertSame(0, $page->filter("form[action=\"/tasks/$done/snooze\"]")->count());
    }
}
