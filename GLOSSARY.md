# Glossary

## Employee

A warehouse worker who uses the API. Identified by a unique email and a display name. All Employees are equal: there are no roles. _Avoid_: User, Worker, Staff.

## Session

A period during which an Employee is authenticated. Starts at login, lasts exactly 7 days and is never extended. Ends early at logout. An Employee can have several Sessions at once (for example, on different devices). _Avoid_: Token (a token is only how a client proves it holds a Session).

## Public endpoint

An endpoint that can be called without a Session. Only `GET /health` and login are public. Every other endpoint requires a Session.
