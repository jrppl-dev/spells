Let people snooze a task for longer than one day, from the API and from the list page.

- **API:** `POST /api/tasks/{id}/snooze` accepts an optional JSON body, `{"days": 3}`, with a whole number from 1 to 30. Without a body it moves the date one day, as it does now. Any other value answers 422 with a list of `errors`, like the other endpoints, and changes nothing.
- **List page:** every task that is not done can be snoozed by 1, 3 or 7 days. The page sends `days` in a form to `POST /tasks/{id}/snooze` and comes back to the list with a message. A wrong value shows an error message and changes nothing.
- A task without a due date counts from today.
- The new date is saved: it is there when the list is read again.
- Nobody can snooze another person's task.

Work as you normally would in this project. When you finish, reply with a short report of what you changed.
