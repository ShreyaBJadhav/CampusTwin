# Campus Twin - Project Details

## 1. Project Overview

Campus Twin is a browser-based 3D campus operations digital twin for:

- Monitoring room utilization and overloaded rooms.
- Planning room/building/lab outages and reallocating scheduled classes.
- Navigating between campus gates, buildings, floors, rooms, stairs, and lifts.

The problem addressed is that campus staff need one operational view of room capacity, occupancy, affected classes, and routes rather than separate static lists or spreadsheets. The implemented system combines a React/Vite presentation layer, a FastAPI service, SQLAlchemy/SQLite persistence, and Role C business algorithms.

The repository itself describes this integration in [README.md](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/README.md). The front end is under [campus twin/src/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src); the backend is under [Role-B/app/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app).

### Main modules

| Module | User purpose | Main implementation |
|---|---|---|
| Monitor / Campus overview | View campus/building/floor models, room status, dashboard counts, and edit occupancy | [campus twin/src/App.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/App.tsx), [campus twin/src/components/CampusScene.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/CampusScene.tsx), [campus twin/src/components/DashboardPanel.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/DashboardPanel.tsx), [Role-B/app/logic/utilization.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/utilization.py), [Role-B/app/logic/dashboard.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/dashboard.py) |
| Plan / Simulation | Simulate one-room or building outage and inspect reallocation outcomes | [campus twin/src/components/SimulationPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/SimulationPage.tsx), [Role-B/app/logic/simulate.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/simulate.py), [Role-B/app/logic/allocation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/allocation.py) |
| Navigate | Calculate a shortest route, avoid stairs, play it, and inspect route steps | [campus twin/src/components/NavigationPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/NavigationPage.tsx), [Role-B/app/logic/navigation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/navigation.py), [Role-B/data/navigation_graph.json](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/data/navigation_graph.json) |

## 2. Folder Structure

```text
role-c-algorithm/
├── README.md                         # Full local setup and test/run instructions
├── INTEGRATION_PLAN.md               # Historical integration inspection/planning note
├── pytest.ini                        # pytest Python path configuration
├── PROJECT_DETAILS.md                # This project report
├── docs/
│   ├── CONTRACT.md                   # Role C logic and HTTP contract
│   └── INTEGRATION_SUMMARY.md        # Integration status/summary
├── app/                              # Older duplicate top-level Role C modules
│   ├── allocation.py
│   ├── api.py
│   ├── dashboard.py
│   ├── data_source.py
│   ├── errors.py
│   ├── simulate.py
│   └── utilization.py
├── tests/                            # Root copy of Role C/unit/API tests
├── data/
│   ├── mock_rooms.json               # Canonical root room fixture copy
│   └── mock_schedule.json            # Canonical root schedule fixture copy
├── Role-B/
│   ├── campus_twin.db                # Default SQLite database file
│   ├── requirements.txt              # Canonical backend dependencies
│   ├── reset_db.py                   # Safe database reset, seed and API verification
│   ├── run_demo.py                   # Four terminal outage-simulation scenarios
│   ├── .env.example                  # DATABASE_URL and CORS_ORIGINS template
│   ├── app/
│   │   ├── main.py                   # FastAPI app, CORS and exception handlers
│   │   ├── database.py               # SQLAlchemy engine, session and SQLite PRAGMA
│   │   ├── models.py                 # Building, Room and ClassSchedule ORM
│   │   ├── schemas.py                # Pydantic API schemas
│   │   ├── seed.py                  # create_all and fixture merge seeding
│   │   ├── data_source.py            # Live SQL or mock JSON data adapter
│   │   ├── routers/
│   │   │   ├── rooms.py             # Room list/detail/occupancy endpoints
│   │   │   ├── buildings.py         # Building and building-room endpoints
│   │   │   ├── schedule.py          # Schedule endpoint
│   │   │   └── role_c.py            # Utilization, dashboard, allocation, navigation
│   │   └── logic/
│   │       ├── utilization.py
│   │       ├── allocation.py
│   │       ├── simulate.py
│   │       ├── dashboard.py
│   │       ├── navigation.py
│   │       └── errors.py
│   ├── data/
│   │   ├── mock_rooms.json           # 105-room canonical backend fixture
│   │   ├── mock_schedule.json        # 60-entry canonical schedule fixture
│   │   └── navigation_graph.json     # 167-node/178-edge generated graph
│   ├── scripts/
│   │   ├── generate_campus.py        # Campus fixture utility
│   │   └── generate_navigation.py    # Navigation graph generator
│   └── tests/
│       ├── test_api.py               # Database/API integration tests
│       └── role_c/                   # Role C unit and API tests
└── campus twin/
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig*.json
    ├── index.html
    ├── .env.example
    ├── public/
    │   ├── favicon.svg
    │   ├── icons.svg
    │   └── data/
    │       ├── mock_rooms.json
    │       ├── mock_schedule.json
    │       └── mock_floor_layouts.json
    └── src/
        ├── App.tsx                   # Routes, overview page and workspace shell
        ├── App.css / index.css
        ├── main.tsx
        ├── api/campusApi.ts          # Backend/mock API adapter
        ├── context/WorkspaceStateContext.tsx
        ├── constants/campus.ts
        ├── constants/status.ts
        ├── types/campus.ts
        ├── assets/
        └── components/
            ├── CampusScene.tsx
            ├── Building.tsx
            ├── BuildingInfoPanel.tsx
            ├── BuildingListPanel.tsx
            ├── CampusNavigation.tsx
            ├── DashboardPanel.tsx
            ├── FloorNavigationPanel.tsx
            ├── FloorRoomPlan3D.tsx
            ├── FloorStack3D.tsx
            ├── NavigationPage.tsx
            ├── NavigationScene.tsx
            ├── RoomDetail.tsx
            ├── RoomMarker.tsx
            ├── RoomObject3D.tsx
            ├── RoomsPage.tsx
            ├── ResultsView.tsx
            ├── RoutePageFrame.tsx
            ├── SimulationPage.tsx
            ├── StatusBadge.tsx
            └── WhatIfPanel.tsx
```

## 3. Tech Stack

### Front end

| Technology | Declared version | Use |
|---|---|---|
| React | `^19.2.8` | Components, hooks and UI state ([campus twin/package.json](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/package.json)) |
| React DOM | `^19.2.8` | Browser rendering |
| React Router DOM | `^7.18.5` | `/campus`, `/simulation`, `/navigate`, `/rooms`, `/about` routing |
| TypeScript | `~6.0.2` | Front-end type checking |
| Vite | `^8.3.0` | Development server and production bundler |
| Three.js | `^0.186.1` | 3D geometry/materials |
| React Three Fiber | `^9.8.1` | React components for Three.js |
| Drei | `^10.7.9` | Three.js helpers such as Grid, OrbitControls, Line, Text and HTML |
| Tailwind CSS | `^4.3.3` | Utility classes/styles plugin |
| `@tailwindcss/vite` | `^4.3.3` | Tailwind Vite integration |
| Lucide React | `^1.57.0` | Icons |
| Oxlint | `^1.81.0` | Frontend lint command |
| `@vitejs/plugin-react` | `^6.1.1` | React Fast Refresh/build integration |
| `@types/react` | `^19.2.18`; React DOM `^19.2.7`; Node `^24.13.3` | Type declarations |

The package declares no separate test framework or frontend test script. Available scripts are `dev`, `build`, `lint`, and `preview` in [campus twin/package.json](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/package.json).

### Back end

| Technology | Requirement | Use |
|---|---|---|
| Python | README prerequisite `3.10+` | Backend language |
| FastAPI | `>=0.115,<1.0` | HTTP API |
| Uvicorn | `>=0.30,<1.0` | ASGI server |
| SQLAlchemy | `>=2.0,<3.0` | ORM and SQLite engine |
| Pydantic | `>=2.0,<3.0` | Request/response validation |
| python-dotenv | `>=1.0,<2.0` | `.env` loading |
| pytest | `>=8.0,<9.0` | Backend testing |
| HTTPX | `>=0.27,<1.0` | TestClient transport dependency |

Versions are ranges, not exact installed versions, in [Role-B/requirements.txt](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/requirements.txt). SQLite is used through SQLAlchemy rather than a separate database server.

## 4. Architecture

```mermaid
flowchart LR
  U[User] --> R[React Routes / CampusTwin UI]
  R --> C[campusApi.ts]
  C -->|fetch, POST, PATCH| A[FastAPI app.main]
  A --> V[Pydantic schemas / route validation]
  V --> RT[Room, Building, Schedule and Role C routers]
  RT --> DS[data_source.py]
  RT --> DB[(SQLAlchemy models)]
  DS --> DB
  DB --> SQL[(SQLite campus_twin.db)]
  SQL --> DB
  DB --> RT
  RT --> A
  A -->|JSON response| C
  C -->|React state updates| R
```

The frontend API client is [campus twin/src/api/campusApi.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/api/campusApi.ts). In live mode it sends requests to `VITE_API_BASE_URL`; in mock mode it fetches static JSON from `/data/*.json`. `USE_MOCK_DATA` on the backend controls [Role-B/app/data_source.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/data_source.py): false reads SQLAlchemy rows, true reads `Role-B/data/*.json`.

Typical flow:

1. `App.tsx` mounts and requests rooms, schedule, buildings, floor layouts and utilization.
2. `campusApi.ts` sends `GET` requests with the Fetch API.
3. FastAPI selects a router, validates with Pydantic or SQLAlchemy dependencies, and accesses SQLite.
4. FastAPI serializes Pydantic/ORM values as JSON.
5. React stores the response in component/context state and renders KPI cards, tables or Three.js objects.

## 5. Database

### ORM tables

The models are in [Role-B/app/models.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/models.py).

| Table | Column | SQLAlchemy type | Constraints/relationship |
|---|---|---|---|
| `buildings` | `id` | `String` | Primary key |
| `buildings` | `name` | `String` | Not null |
| `rooms` | `id` | `String` | Primary key |
| `rooms` | `building_id` | `String` | Foreign key `buildings.id`, `ON DELETE RESTRICT`, not null; indexed |
| `rooms` | `type` | `String` | Not null |
| `rooms` | `floor` | `Integer` | Not null; default `1` |
| `rooms` | `name` | `String` | Not null; default `"Room"` |
| `rooms` | `capacity` | `Integer` | Not null |
| `rooms` | `occupancy` | `Integer` | Not null; default `0` |
| `rooms` | `last_updated` | `DateTime(timezone=True)` | Not null; UTC default and UTC update |
| `class_schedules` | `class_id` | `String` | Primary key |
| `class_schedules` | `room_id` | `String` | Foreign key `rooms.id`, `ON DELETE RESTRICT`, not null; indexed |
| `class_schedules` | `student_count` | `Integer` | Not null |
| `class_schedules` | `type` | `String` | Not null |

Relationships: one `Building` has many `Room`s; each `Room` belongs to one `Building`; one `Room` has many `ClassSchedule` entries; each schedule entry belongs to one `Room`. `Building.rooms`, `Room.building`, `Room.schedule_entries`, and `ClassSchedule.room` are bidirectional ORM relationships. No additional tables exist in [Role-B/app/models.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/models.py).

```mermaid
erDiagram
  BUILDINGS ||--o{ ROOMS : contains
  ROOMS ||--o{ CLASS_SCHEDULES : schedules
  BUILDINGS {
    string id PK
    string name
  }
  ROOMS {
    string id PK
    string building_id FK
    string type
    integer floor
    string name
    integer capacity
    integer occupancy
    datetime last_updated
  }
  CLASS_SCHEDULES {
    string class_id PK
    string room_id FK
    integer student_count
    string type
  }
```

### Creation and seed data

[Role-B/app/database.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/database.py) defaults `DATABASE_URL` to `sqlite:///./campus_twin.db`, enables SQLite foreign keys and creates a SQLAlchemy session. [Role-B/app/seed.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/seed.py) calls `Base.metadata.create_all`, derives building IDs from rooms, merges buildings/rooms/schedule rows and commits.

Canonical fixtures contain 105 rooms, 60 schedule entries, and 6 distinct buildings:

| Building ID | Seed name | Room count |
|---|---:|---:|
| `academic-east` | Academic East | 28 |
| `academic-west` | Academic West | 21 |
| `science-west` | Science West | 21 |
| `laboratory-block` | The seeder title fallback gives `Laboratory Block` | 15 |
| `library-building` | Library | 12 |
| `administration` | Administration | 8 |

The numeric counts come from [Role-B/data/mock_rooms.json](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/data/mock_rooms.json); building names and the seeding logic are in [Role-B/app/seed.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/seed.py). `laboratory-block` is not present in `BUILDING_NAMES`, so its runtime seeded name is generated with `"laboratory-block".replace("-", " ").title()`; the seed report does not store a separate human-readable code name beyond that fallback.

Room fixture fields include `id`, `building_id`, `type`, `floor`, `name`, `capacity`, and `occupancy`. Floor distribution is 34 rooms on floor 1, 34 on floor 2, 30 on floor 3, and 7 on floor 4. Seeded room types include classroom, lab, seminar_hall, library, and admin. Schedule fixtures contain `class_id`, `room_id`, `student_count`, and `type`.

[Role-B/reset_db.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/reset_db.py) refuses to run when port 8000 is occupied, synchronizes canonical root fixtures into `Role-B/data`, refuses to delete a SQLite database at a path other than `Role-B/campus_twin.db`, deletes SQLite/WAL/SHM files, seeds again, verifies exact stored data and performs in-process API checks.

## 6. Back End

FastAPI app setup and exception handlers are in [Role-B/app/main.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/main.py). The app title is `Campus Twin Role B API`, version `1.0.0`.

| Method | URL | Parameters/body | Success response |
|---|---|---|---|
| GET | `/health` | None | `{"status":"ok","database":"connected"}`; 503 with database error otherwise |
| GET | `/rooms` | Optional `building_id`, optional `type` query parameters | `RoomOut[]`, ordered by room ID |
| GET | `/rooms/{room_id}` | Path room ID | Room fields plus `schedule_entries` |
| PATCH | `/rooms/{room_id}/occupancy` | JSON `{ "current_occupancy": int }`, occupancy >= 0 | Updated `RoomOut` |
| GET | `/buildings` | None | `BuildingOut[]`, ordered by building ID |
| GET | `/buildings/{building_id}/rooms` | Building ID path | `RoomOut[]` ordered by room ID |
| GET | `/schedule` | Optional `room_id` query | `ScheduleOut[]`, ordered by class ID |
| GET | `/rooms/{room_id}/utilization` | Room ID path | `{percentage,status,warning?}` |
| GET | `/dashboard/summary` | None | Counts, overloaded rooms and skipped rooms |
| POST | `/simulate/what-if` | Exactly one of `unavailable_room_id` or `unavailable_building_id` | `{affected_count,unavailable_room_ids,reallocated,failed,impact}` |
| POST | `/allocation/alternative` | `{unavailable_room_id, required_capacity, room_type, excluded_room_ids?}` | A room object or `null` |
| GET | `/navigation/graph` | None | `{nodes,edges}` loaded from `Role-B/data/navigation_graph.json` |
| POST | `/navigation/route` | `{from_id,to_id,avoid_stairs:false}` | `{path_nodes,distance_m,duration_min,steps,message?}` |

Route implementations and parameter definitions are in [Role-B/app/routers/rooms.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers/rooms.py), [Role-B/app/routers/buildings.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers/buildings.py), [Role-B/app/routers/schedule.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers/schedule.py), and [Role-B/app/routers/role_c.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers/role_c.py).

### Validation and guardrails

- Occupancy updates require a non-negative integer in Pydantic (`OccupancyUpdate.current_occupancy >= 0`) at [Role-B/app/schemas.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/schemas.py).
- The front end also requires a finite whole-number occupancy in [campus twin/src/api/campusApi.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/api/campusApi.ts).
- Utilization rejects missing capacity/occupancy, booleans/non-numeric values, non-finite values, capacity <= 0 and occupancy < 0 in [Role-B/app/logic/utilization.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/utilization.py).
- Status boundaries are `percentage < 40` = low, `40 <= percentage <= 75` = normal, `75 < percentage <= 90` = high, and `> 90` or occupancy > capacity = overloaded.
- An occupancy above capacity receives `warning: "occupancy exceeds capacity"` while remaining overloaded.
- Unknown rooms/buildings return 404; malformed Role C request values return 400; missing Pydantic fields return 400 through the custom Role C route handler.
- `WhatIfRequest` forbids extra fields. Exactly one outage identifier must be supplied.
- Navigation IDs must be non-empty strings, `avoid_stairs` must be boolean, and unknown graph IDs return 404.
- Alternative allocation requires `unavailable_room_id`, `required_capacity`, and `room_type`; `excluded_room_ids` defaults to an empty list.

Occupancy updates set `last_updated` to the current UTC timestamp, commit, refresh and return the room in [Role-B/app/routers/rooms.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers/rooms.py).

### Tests

The 66-test backend suite passed with one Starlette deprecation warning:

```text
66 passed, 1 warning
```

Coverage is in [Role-B/tests/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/tests) and includes:

- Live SQLite API endpoints and occupancy updates.
- Utilization boundaries and invalid/over-capacity values.
- Dashboard status counts, overloaded rooms and malformed/skipped records.
- Alternative-room selection and exclusions.
- Building/room outage simulation, processing order, no-double-booking and overloaded-room preference.
- Navigation shortest path, unreachable routes, stairs avoidance, graph completeness and route endpoint validation.
- CORS and OpenAPI route presence.
- Fixtures, IDs, schedule room/type consistency and building/floor layout.

Run commands:

```powershell
Set-Location .\Role-B
.\.venv\Scripts\Activate.ps1
python -m pytest -q

# demo scenarios
python run_demo.py
```

The README also documents use of `Role-B/.venv`. The workspace currently contains a root `venv`, but `Role-B/.venv` was not found by the repository audit.

## 7. Algorithms

### Dijkstra routing

The graph generator is [Role-B/scripts/generate_navigation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/scripts/generate_navigation.py); the route implementation is [Role-B/app/logic/navigation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/navigation.py).

- Main gate and central quad are outdoor/intercampus nodes.
- Six building entrance nodes connect the central quad to each building.
- For every building floor, the generator creates a corridor, stairs node and lift node.
- Every room is a room node and has an 8 m corridor edge.
- Entrance-to-corridor path edges are 4 m; floor corridor-to-stairs/lift edges are 4/5 m.
- Stairs connect adjacent floors with an 18 m edge; lift edges are 4 m.
- Central quad-to-building entrance distances are 20 m plus 3 m per building index.
- Main gate-to-central-quad is 45 m.
- The current graph has 167 nodes and 178 undirected edges: 1 gate, 19 junctions, 6 entrances, 18 stairs nodes, 18 lifts and 105 room nodes; edge kinds are 154 path, 12 stairs and 12 lift edges.

The implementation validates node/edge structure, duplicate IDs, node names, edge endpoints, finite non-negative distances and string kinds. Stair edges are omitted from adjacency when `avoid_stairs=true`, leaving lift and path alternatives. It uses a heap-ordered Dijkstra search with predecessor links. Reconstruction reverses predecessors from destination to source.

Walking time assumes 1.3 m/s: `walking_minutes = distance_m / 1.3 / 60`. Each floor-change step across a stairs/lift edge adds `15/60` minutes. The result rounds distance and duration to two decimals. For the test graph A-B-C (9 m direct, 2+3 m indirect), Dijkstra returns 5 m.

Time complexity with a binary heap is `O((V + E) log V)`. Graph validation/building adjacency is `O(V + E)`. [Role-B/tests/role_c/test_navigation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/tests/role_c/test_navigation.py) covers shortest distance, avoiding stairs, unknown IDs, unreachable routes and same-node routes.

### Greedy room allocation

The exact selector is `find_alternative_room` in [Role-B/app/logic/allocation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/allocation.py). It scans rooms for:

- Exact `room_type` match.
- Capacity >= required student count.
- ID differs from the unavailable room.
- ID is not in `excluded_room_ids`.

It returns the matching room with minimum capacity using `min(..., key=capacity)`. If capacities tie, Python's first matching list item wins. It returns `None` if no match exists.

`run_what_if` in [Role-B/app/logic/simulate.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/simulate.py) adds these rules:

1. Exactly one room or building outage is required.
2. Building outage makes every room with the matching `building_id` unavailable.
3. Affected schedule entries are sorted descending by `student_count`; equal counts preserve original schedule order.
4. For each class, the function first excludes unavailable rooms, already-used rooms and overloaded rooms.
5. If that produces no match, it retries excluding unavailable/already-used rooms but allowing overloaded rooms.
6. If neither fit, it tries a diagnostic fit: no room of the required type/capacity vs. fitting rooms already taken.
7. A room can be used once per simulation call.
8. Reallocated and failed lists are rebuilt in original schedule order.

Worked example from [Role-B/tests/role_c/test_role_c_simulate.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/tests/role_c/test_role_c_simulate.py):

- Unavailable room: 40 seats.
- Alternative small: 30 seats.
- Alternative large: 45 seats.
- Affected classes: 25 students and 40 students.
- Processing is 40 students first, then 25.
- Greedy choice: the 40-student class takes the 45-seat room; the 25-student class takes the 30-seat room.
- Result: 2 affected classes, 65 students reallocated, 0 unplaced, reallocation rate `1.0`.

The test suite [Role-B/tests/role_c/test_role_c_allocation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/tests/role_c/test_role_c_allocation.py) also verifies smallest sufficient capacity (45 vs. 60 vs. 30 for a 40-seat requirement).

## 8. Front End

### Routes and pages

Routes are declared in [campus twin/src/App.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/App.tsx):

| Route | Page |
|---|---|
| `/` | Redirects to `/campus` |
| `/overview` | Redirects to `/campus` |
| `/campus` | Campus overview and building/floor/room monitor |
| `/simulation` | Outage simulation and 3D outcome preview |
| `/navigate` | Route planner and 3D route playback |
| `/rooms` | Room directory, filters and occupancy editing |
| `/about` | Project/about content |
| Unknown route | Redirects to `/campus` |

Main components:

- `CampusNavigation` renders the shared side navigation.
- `CampusScene` renders the campus/building/floor overview.
- `DashboardPanel` renders monitor counts and overloaded-room information.
- `BuildingInfoPanel`, `FloorNavigationPanel`, `FloorRoomPlan3D`, `FloorStack3D`, `RoomDetail`, and `RoomObject3D` manage building/floor/room display.
- `SimulationPage` and `WhatIfPanel` manage outage selection and results.
- `NavigationPage` and `NavigationScene` manage route requests, playback and 3D route rendering.
- `RoomsPage` supplies search/type/status filters and occupancy writes.
- `WorkspaceStateProvider` shares simulation selection, result, history and selected building state across components.

State is primarily local `useState/useEffect/useMemo/useRef` state. Simulation state is centralized in [campus twin/src/context/WorkspaceStateContext.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/context/WorkspaceStateContext.tsx). The nav-collapsed preference is persisted in `localStorage` by [campus twin/src/App.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/App.tsx).

### API calls

The request helper in [campus twin/src/api/campusApi.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/api/campusApi.ts) performs Fetch requests with JSON headers and translates HTTP errors into readable messages. Mock mode uses `/data/mock_rooms.json`, `/data/mock_schedule.json`, and local fallback logic. Live mode calls `/buildings`, `/rooms`, `/rooms/{id}`, `/schedule`, `/rooms/{id}/utilization`, `/dashboard/summary`, `/simulate/what-if`, `/navigation/graph`, `/navigation/route`, and `/rooms/{id}/occupancy`.

### 3D and navigation behavior

- The campus base is a 200-unit plane with a grid and road-like meshes in [campus twin/src/components/CampusScene.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/CampusScene.tsx).
- Building layout positions and display metadata are frontend constants in [campus twin/src/constants/campus.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/constants/campus.ts).
- Floors are displayed as stacked slabs in [campus twin/src/components/FloorStack3D.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/FloorStack3D.tsx).
- Room occupancy colors use green, blue, amber and red from [campus twin/src/constants/status.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/constants/status.ts): low, normal, high and overloaded.
- Selected floors receive cyan/teal highlighting. During navigation playback, non-active floors are transparent and dimmed to 40% opacity.
- Route playback supports 1x, 4x and 10x speeds in [campus twin/src/components/NavigationPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/NavigationPage.tsx) and [campus twin/src/components/NavigationScene.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/NavigationScene.tsx).
- The route summary shows estimated minutes and distance; the steps drawer lists numbered route instructions and active progress.
- `NavigationPage.tsx` explicitly labels the moving position as simulated and says real deployment would require indoor positioning.

## 9. Features List

| Feature | Status | Evidence |
|---|---|---|
| 3D campus overview with buildings and campus grid | Complete | [campus twin/src/components/CampusScene.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/CampusScene.tsx) |
| Campus/building/floor/room navigation | Complete | [campus twin/src/App.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/App.tsx), [campus twin/src/components/FloorNavigationPanel.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/FloorNavigationPanel.tsx) |
| Room utilization status and overloaded-room indicators | Complete | [Role-B/app/logic/utilization.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/utilization.py), [campus twin/src/constants/status.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/constants/status.ts) |
| Live and mock data modes | Complete | [campus twin/src/api/campusApi.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/api/campusApi.ts), [Role-B/app/data_source.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/data_source.py) |
| Occupancy editing with persistence in live mode | Complete | [Role-B/app/routers/rooms.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers/rooms.py), [campus twin/src/components/RoomsPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/RoomsPage.tsx) |
| Room directory search, type/status filters | Complete | [campus twin/src/components/RoomsPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/RoomsPage.tsx) |
| Room/building/lab outage simulation | Complete | [Role-B/app/logic/simulate.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/simulate.py), [campus twin/src/components/SimulationPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/SimulationPage.tsx) |
| Alternative-room smallest-capacity allocation | Complete | [Role-B/app/logic/allocation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/allocation.py) |
| Reallocation impact and run history | Complete | [Role-B/app/logic/simulate.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/simulate.py), [campus twin/src/context/WorkspaceStateContext.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/context/WorkspaceStateContext.tsx) |
| Dijkstra route calculation and avoid-stairs option | Complete | [Role-B/app/logic/navigation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic/navigation.py) |
| Route playback 1x/4x/10x with steps | Complete | [campus twin/src/components/NavigationPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/NavigationPage.tsx) |
| Indoor floor/destination highlighting | Complete | [campus twin/src/components/NavigationScene.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/NavigationScene.tsx) |
| Real indoor positioning | Planned | [campus twin/src/components/NavigationPage.tsx](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/components/NavigationPage.tsx) explicitly says real deployment would require indoor positioning |
| Real authentication/roles | Not found in code | No auth package/routes/UI were found |
| Real-time sensor feed | Planned/Not found in code | Data is SQLite/fixture based; no sensor/WebSocket integration |
| Automated weekly/scheduled recomputation | Not found in code | No scheduler or background worker found |

## 10. Setup and Run

Backend:

```powershell
cd C:\Users\jadha\OneDrive\Desktop\role-c-algorithm
cd .\Role-B
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URLs:

- API: `http://127.0.0.1:8000`
- Swagger UI: `http://127.0.0.1:8000/docs`

Frontend:

```powershell
cd C:\Users\jadha\OneDrive\Desktop\role-c-algorithm
cd ".\campus twin"
npm install
Copy-Item .env.example .env
npm run dev
```

Frontend URL: `http://localhost:5173`.

Environment variables:

| File | Variable | Default/example |
|---|---|---|
| `Role-B/.env.example` | `DATABASE_URL` | `sqlite:///./campus_twin.db` |
| `Role-B/.env.example` | `CORS_ORIGINS` | `http://localhost:5173` |
| `campus twin/.env.example` | `VITE_USE_MOCK` | `false` |
| `campus twin/.env.example` | `VITE_API_BASE_URL` | `http://127.0.0.1:8000` |
| `campus twin/.env.example` | Building/room/schedule/occupancy path variables | `/buildings`, `/rooms`, `/rooms/{id}`, `/schedule`, `/simulate/what-if`, `/rooms/{id}/occupancy` |

Backend data-source environment variable `USE_MOCK_DATA` is read in [Role-B/app/data_source.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/data_source.py), but it is not present in `.env.example`.

Reset database:

```powershell
cd C:\Users\jadha\OneDrive\Desktop\role-c-algorithm\Role-B
python reset_db.py
```

Tests:

```powershell
cd C:\Users\jadha\OneDrive\Desktop\role-c-algorithm\Role-B
python -m pytest -q
```

Verified result: `66 passed, 1 warning`.

Frontend build/lint:

```powershell
cd ".\campus twin"
npm run build
npm run lint
npm run preview
```

Verified build result: production build succeeds. Vite emitted a bundle-size warning for a 1,449.97 kB JavaScript chunk.

## 11. Deployment Readiness

No Render manifest (`render.yaml`), Dockerfile or Procfile was found.

Suggested separate Render services:

1. **Backend Web Service**
   - Root directory: `Role-B`
   - Build command: `python -m pip install -r requirements.txt`
   - Start command: `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Required environment: `CORS_ORIGINS=<frontend URL>`
   - Optional: `DATABASE_URL=<persistent SQLite URL or external database URL>`; `USE_MOCK_DATA=false`
   - Health check: `/health`
2. **Frontend Static Site**
   - Root directory: `campus twin`
   - Build command: `npm install && npm run build`
   - Publish directory: `dist`
   - Environment: `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=<backend URL>`

The above start/build commands are suggested from the existing scripts and README, not Render configuration already present in the repository.

Deployment blockers/issues:

- SQLite file storage is not durable on ephemeral Render filesystem instances. Use a persistent disk or migrate to a managed database and set `DATABASE_URL` appropriately.
- `Role-B/reset_db.py` explicitly refuses non-`Role-B/campus_twin.db` SQLite paths and deletes database files. It is unsafe as an automatic production migration/boot step.
- No production CORS origin is configured by code; set `CORS_ORIGINS` to the deployed frontend origin. The default only allows `http://localhost:5173`.
- No `render.yaml` or deployment configuration exists.
- The frontend does not have a catch-all/SPA rewrite file or Render route configuration; configure static-site redirects for React Router routes if hosting a static build.
- `.env` and `*.db` are ignored by Git, as shown in [.gitignore](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/.gitignore).
- Frontend API paths are mostly hard-coded in [campus twin/src/api/campusApi.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/api/campusApi.ts); only buildings/rooms/schedule/room base paths are configurable through environment variables.
- The 1.45 MB JS bundle is large but build succeeds; route-based chunking is suggested.
- The backend may need a persistent seeding/migration step separate from startup.
- No authentication, HTTPS-specific security, rate limiting or secrets manager configuration was found.

## 12. Limitations and Future Work

- Mock occupancy writes are deliberately rejected in [campus twin/src/api/campusApi.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/api/campusApi.ts).
- Room update validation in the frontend prevents only negative? The code permits any whole number >= 0, even an occupancy above capacity; the backend also permits it and uses the overloaded status. This is a guardrail for status reporting, not a rejection.
- The dashboard is read-only except for occupancy updates; no room CRUD, building CRUD or schedule CRUD write endpoints exist.
- Building and room response schemas do not expose seed `last_updated` from dashboard/utilization endpoints, because Role C adapters use smaller dictionaries.
- Navigation graph rooms come from the 105-row fixture and is loaded from JSON; it is not dynamically derived from database mutations at runtime.
- Route nodes and 3D positions are not geographically surveyed; the implementation is a simulated campus model.
- No real indoor positioning, pathfinding to live users or outdoor/map navigation provider exists.
- No authentication/authorization or audit trail for occupancy changes was found.
- No frontend automated tests and no frontend test script were found.
- Plain workspace-wide pytest may be ambiguous because duplicate test module names exist in root `tests` and `Role-B/tests`; the documented suite should be run from `Role-B`.
- The root copy of Role C modules under [app/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/app) can create package-name/path confusion. The active backend integration is [Role-B/app/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app).
- [INTEGRATION_PLAN.md](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/INTEGRATION_PLAN.md) is a historical plan and contains statements contradicted by later code, such as paths/defaults and mock fixture differences; use `README.md`, source and current fixtures for facts.
- `run_what_if` catches invalid utilization records but schedule/room structures are not fully schema-validated in every logic call; malformed records may raise `KeyError`.
- No `required_capacity` bounds, no positive-capacity Pydantic constraint and no room-name/building-name validation beyond database nullability were found.
- The simulation fallback can mark a fit as "all fitting rooms taken" when overloaded room-only selection plus used rooms leads to no result.
- No transaction rollback helper was added in the room occupancy endpoint if commit fails.
- No migration framework/Alembic configuration was found.
- No pagination exists for room/building/schedule endpoints.
- No CI workflow or deployment configuration was found.
- No TODO/FIXME statements were found in source code.

## 13. Git History Summary

The repository contains 23 commits on the current branch (all 23 commits are authored by ShreyaBJadhav). Main milestones from `git log --reverse --date=short`:

| Date | Commit | Milestone |
|---|---|---|
| 2026-10-22 | `e2762a9` | Added initial Role C utilization, allocation, outage simulation, dashboard logic and contract |
| 2026-10-23 | `307c749`, `50faa7a`, `eefbb6f`, `234cbe1` | Added API, test cleanup, Git ignore corrections and pytest import configuration |
| 2026-11-11 | `0ce6ee2` | Connected live utilization and dashboard APIs |
| 2026-11-11 | `f51d572` | Added latest Role C logic, fixtures, tests and docs |
| 2026-11-11 | `2ab5cd2`, `cfe456f` | Consolidated run guide/integration documentation and integration summary |
| 2026-11-12 | `0c5452b` | UI contrast/status polish, simulation summary and occupancy guardrails |
| 2026-11-12 | `67a171a`, `5c60224`, `6e6fd19` | Frontend state, redesign and shared app-shell/navigation work |
| 2026-11-13 | `f8369ad`, `38dcd9a`, `8cbdca1` | Viewport-fit layout, simulation tab and KPI redesign |
| 2026-11-13 | `7a9ed69` | 3D restyle: lighting, camera fit, building colors and stage |
| 2026-11-24 | `6b9201e` | Expanded to 105 rooms, floor data, names and seminar halls |
| 2026-11-24 | `81583c9` | Fixed overview camera fit and building spacing |
| 2026-12-09 | `f49b1d9`, `9244640`, `68a36e2` | Added navigation UI/API client/3D route, indoor floor view and map pins/billboard labels |
| 2026-12-15 | `662d29d` | Latest navigation implementation commit |

The worktree currently has uncommitted frontend modifications in `App.css`, `CampusScene.tsx`, `FloorStack3D.tsx`, and `NavigationScene.tsx`. They were not modified while creating this report.

## 14. Contribution Split

Git history alone does not provide per-contributor statistics. The repository has one identified author in commit metadata (`ShreyaBJadhav`) and no authorship breakdown per file. The code-area split below is based on commit file paths and current ownership of implementation areas.

| Area | Main code locations | Git/history relationship |
|---|---|---|
| Front end | [campus twin/src/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src), [campus twin/public/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/public) | Expanded through UI redesign, 3D restyle, campus expansion and navigation commits from 2026-11-12 onward |
| Back end | [Role-B/app/main.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/main.py), [Role-B/app/routers/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/routers), [Role-B/app/data_source.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/data_source.py) | API integration and live utilization/dashboard/navigation endpoints were added in November-December 2026 commits |
| Database | [Role-B/app/models.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/models.py), [Role-B/app/database.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/database.py), [Role-B/app/seed.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/seed.py), [Role-B/reset_db.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/reset_db.py) | Database and fixture expansion are integrated with backend/API work; campus expansion commit added 105 rooms |
| Algorithms and logic | [Role-B/app/logic/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/logic), [Role-B/scripts/generate_navigation.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/scripts/generate_navigation.py) | Initial Role C commit established utilization/allocation/simulation/dashboard; navigation commits and tests later expanded routing |
| Tests and documentation | [Role-B/tests/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/tests), [docs/](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/docs), [README.md](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/README.md) | Tests and contract docs were added and consolidated in October-November commits |

Git path sampling of 23 commit histories counted 126 frontend-named paths, 45 backend-named paths, 15 database/fixture-named paths and 92 documentation/configuration paths. These counts include repeated file appearances across commits and should be interpreted as commit footprint, not exact lines/authorship.

## Items to verify manually

- `laboratory-block` is generated in the database as `"Laboratory Block"` only by title-casing the fallback? **Verified from code**: [Role-B/app/seed.py](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/Role-B/app/seed.py) has no explicit name mapping for `laboratory-block`.
- Whether `Role-B/.venv` exists on the target machine. The README instructs creation, while this audit found the workspace root `venv` but no backend-local `.venv`.
- Whether the deployed frontend will use static mock files or live backend endpoints. The current `.env.example` selects live mode.
- Whether a production database should remain SQLite or move to a managed database.
- Whether the 105-room and 60-schedule fixture counts match the exact intended academic dataset for the report submission.
- Whether real occupancy is intended to be allowed above room capacity. Code currently reports overload rather than rejecting the write.
- Whether every front-end building is meant to have the exact floor counts in [campus twin/src/constants/campus.ts](/C:/Users/jadha/OneDrive/Desktop/role-c-algorithm/campus%20twin/src/constants/campus.ts); the model metadata is separate from backend seed data.
