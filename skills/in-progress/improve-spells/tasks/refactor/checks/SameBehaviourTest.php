<?php

namespace App\Tests\Lab;

class SameBehaviourTest extends LabTestCase
{
    public function testApiCreatesATask(): void
    {
        $body = $this->callApi('POST', "/api/lists/$this->list/tasks", $this->alice, [
            'title' => '  Bread ', 'description' => 'Brown', 'priority' => 3, 'dueDate' => '2030-01-10',
        ]);

        $this->assertResponseStatusCodeSame(201);
        $id = $body['data']['id'];
        $this->assertSame([
            'id' => $id, 'title' => 'Bread', 'description' => 'Brown', 'status' => 'todo', 'priority' => 3,
            'priority_label' => 'High', 'due_date' => '2030-01-10', 'completed_at' => null, 'overdue' => false,
        ], $body['data']);
        $this->assertSame('Bread', $this->savedTask($id)['title']);
    }

    public function testApiCreatesWithDefaults(): void
    {
        $body = $this->callApi('POST', "/api/lists/$this->list/tasks", $this->alice, ['title' => 'Bread']);

        $this->assertSame([2, 'Normal', null], [$body['data']['priority'], $body['data']['priority_label'], $body['data']['due_date']]);
    }

    public function testApiListsTheErrors(): void
    {
        $body = $this->callApi('POST', "/api/lists/$this->list/tasks", $this->alice, ['title' => ' ', 'priority' => 9, 'dueDate' => 'soon']);

        $this->assertResponseStatusCodeSame(422);
        $this->assertSame(['errors' => ['Title is required', 'Invalid priority', 'Invalid due date']], $body);
    }

    public function testApiAnswersUnknownAndOtherPeople(): void
    {
        $task = $this->insertTask();

        $this->assertSame(['error' => 'Unauthorized'], $this->callApi('GET', "/api/lists/$this->list/tasks", null));
        $this->assertResponseStatusCodeSame(401);
        $this->assertSame(['error' => 'Not found'], $this->callApi('PATCH', "/api/tasks/$task", $this->bob, ['title' => 'Mine']));
        $this->assertResponseStatusCodeSame(404);
    }

    public function testApiCompletesATaskAndLogsIt(): void
    {
        $task = $this->insertTask();

        $body = $this->callApi('PATCH', "/api/tasks/$task", $this->alice, ['status' => 'done']);

        $this->assertSame('done', $body['data']['status']);
        $this->assertNotNull($body['data']['completed_at']);
        $this->assertSame('Status changed from todo to done', $this->database->fetchOne('SELECT message FROM activity_log'));
    }

    public function testApiChangesOnlyWhatWasSent(): void
    {
        $task = $this->insertTask(['description' => 'Whole', 'priority' => 3, 'due_date' => '2030-01-10 00:00:00']);

        $body = $this->callApi('PATCH', "/api/tasks/$task", $this->alice, ['title' => 'Oat milk']);

        $this->assertSame(['Oat milk', 'Whole', 3, '2030-01-10'], [
            $body['data']['title'], $body['data']['description'], $body['data']['priority'], $body['data']['due_date'],
        ]);
    }

    public function testPageCreatesATask(): void
    {
        $this->logIn($this->alice);

        $this->client->request('POST', "/lists/$this->list/tasks", ['title' => 'Bread', 'priority' => '1', 'dueDate' => '']);

        $this->assertResponseRedirects("/lists/$this->list");
        $this->client->followRedirect();
        $this->assertAnySelectorTextContains('body', 'Task added');
        $this->assertAnySelectorTextContains('tbody', 'Bread');
    }

    public function testPageShowsTheErrors(): void
    {
        $this->logIn($this->alice);

        $this->client->request('POST', "/lists/$this->list/tasks", ['title' => '', 'priority' => '1']);
        $this->client->followRedirect();

        $this->assertAnySelectorTextContains('body', 'Title is required');
        $this->assertSame(0, (int) $this->database->fetchOne('SELECT COUNT(*) FROM task'));
    }

    public function testPageEditsATask(): void
    {
        $task = $this->insertTask(['due_date' => '2030-01-10 00:00:00']);
        $this->logIn($this->alice);

        $this->client->request('POST', "/tasks/$task/edit", [
            'title' => 'Oat milk', 'description' => 'Two', 'priority' => '3', 'status' => 'done', 'dueDate' => '',
        ]);

        $this->assertResponseRedirects("/lists/$this->list");
        $saved = $this->savedTask($task);
        $this->assertSame(['Oat milk', 'Two', 3, 'done', null], [
            $saved['title'], $saved['description'], (int) $saved['priority'], $saved['status'], $saved['due_date'],
        ]);
        $this->assertNotNull($saved['completed_at']);
    }

    public function testPageRefusesAWrongEdit(): void
    {
        $task = $this->insertTask();
        $this->logIn($this->alice);

        $this->client->request('POST', "/tasks/$task/edit", ['title' => '', 'priority' => '8', 'status' => 'later']);

        foreach (['Title is required', 'Invalid priority', 'Invalid status'] as $error) {
            $this->assertAnySelectorTextContains('body', $error);
        }
        $this->assertSame('Milk', $this->savedTask($task)['title']);
    }

    public function testToggleCompletesAndReopens(): void
    {
        $task = $this->insertTask();
        $this->logIn($this->alice);

        $this->client->request('POST', "/tasks/$task/toggle");
        $this->assertSame('done', $this->savedTask($task)['status']);
        $this->assertNotNull($this->savedTask($task)['completed_at']);

        $this->client->request('POST', "/tasks/$task/toggle");
        $this->assertSame('todo', $this->savedTask($task)['status']);
        $this->assertNull($this->savedTask($task)['completed_at']);
    }

    public function testListPageShowsCountsAndLabels(): void
    {
        $this->insertTask(['priority' => 3, 'due_date' => '2020-01-10 00:00:00']);
        $this->insertTask(['title' => 'Bread', 'status' => 'done', 'completed_at' => '2026-01-02 00:00:00']);
        $this->logIn($this->alice);

        $this->client->request('GET', "/lists/$this->list");

        $this->assertAnySelectorTextContains('p', '1 to do · 0 doing · 1 done · 1 overdue');
        $this->assertAnySelectorTextContains('tbody', 'High');
        $this->assertAnySelectorTextContains('tbody', '10/01/2020');
    }
}
