# HTTP Monitor

HTTP Monitor is a web programming course project. It provides a dashboard for managing monitored websites and viewing their HTTP check results, daily statistics, and alerts.

The frontend is built with HTML, CSS, and vanilla JavaScript. It uses the Fetch API to communicate with the server defined in `http-monitor.yaml`. No frontend framework or build step is required.

## Features

- User registration, login, and logout
- Bearer token authentication with `sessionStorage`
- List and register monitored URLs (up to 20 per user)
- Edit the check interval and failure threshold
- View website status, last check time, HTTP status code, and consecutive failures
- View daily statistics with a simple chart and monitoring alerts
- Input validation, loading messages, and error handling
- Responsive layout for desktop and mobile screens

## Requirements

- Node.js and npm (for the Prism mock server)
- Python 3 (for the local frontend server)
- A modern web browser

## How to Run

Clone the repository and open its root directory:

```bash
git clone https://github.com/Hossein8201/Http-monitoring.git
cd Http-monitoring
```

### 1. Start the mock server

In the first terminal, run:

```bash
npx --yes @stoplight/prism-cli mock http-monitor.yaml -p 4010
```

Prism reads the OpenAPI contract and serves example API responses at `http://localhost:4010`. The first run may download Prism.

### 2. Start the frontend

Keep Prism running. In a second terminal, from the repository root, run:

```bash
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Open [http://localhost:5500](http://localhost:5500) in your browser. You can also use VS Code Live Server to serve the `frontend` directory. Do not open `index.html` directly as a local file, because the JavaScript uses ES modules.

## Try the Dashboard

Use the example credentials from the API contract:

- Username: `demo_user`
- Password: `example-password`

1. Use **Register** to try account creation, then switch to **Sign in**.
2. Sign in and view the monitored URLs in the dashboard.
3. Use **Add URL** to register `https://example.com` with an interval of 30 seconds and a threshold of 3.
4. Edit the existing URL with ID 1 and change its interval to 60 seconds.
5. Select the existing URL with ID 1 in **Monitoring details**. Its alerts are loaded automatically.
6. Select `2026-12-05` as the UTC date and click **View statistics** to see the example daily results.
7. Log out to clear the session.

The time and dates shown in the monitoring results are in UTC. The interval must be between 30 and 300 seconds, and the failure threshold must be between 0 and 100.

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/users` | Create an account |
| POST | `/login` | Receive an access token |
| GET | `/urls` | List the user's URLs |
| POST | `/urls` | Register a URL |
| PATCH | `/urls/{id}` | Update monitoring settings |
| GET | `/urls/{id}/statistics?date=YYYY-MM-DD` | Get daily statistics |
| GET | `/urls/{id}/alerts` | Get monitoring alerts |

All endpoints except registration and login require the `Authorization: Bearer <token>` header. The API client adds this header automatically. A `401` response from a protected endpoint clears the session and returns the user to the login form.

## Project Structure

```text
Http-monitoring/
├── frontend/
│   ├── index.html          # Page layout and forms
│   ├── css/
│   │   └── style.css       # Layout and responsive styles
│   └── js/
│       ├── config.js       # API address and token storage key
│       ├── api.js          # Shared Fetch API client
│       ├── app.js          # Application setup and view changes
│       ├── auth.js         # Registration and session management
│       ├── urls.js         # URL list, creation, and editing
│       ├── statistics.js   # Daily statistics and chart
│       ├── alerts.js       # Monitoring alerts
│       └── ui.js           # Shared UI helper functions
├── http-monitor.yaml       # OpenAPI contract
└── README.md
```

## Mock Server and Real Backend

Prism returns examples from the OpenAPI contract. It does not create real accounts, perform HTTP monitoring, or permanently store changes. As a result, refreshing the URL list may restore the example data, and a response may not match the selected URL or date. The application displays the returned data and handles these differences without inventing results.

To connect the frontend to the Go backend when it is available, change the API address in `frontend/js/config.js`:

```js
export const API_BASE_URL = "http://localhost:8080";
```

The backend must implement the same API contract and allow requests from the frontend origin using CORS. No other frontend code needs to change if the backend follows the contract.

## AI Assistance

ChatGPT was used for step-by-step planning, help with the frontend implementation, code review, and README writing.
