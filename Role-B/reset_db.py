import json
import os
import socket
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.engine import make_url


ROOT = Path(__file__).resolve().parent
ROOT_DATA = ROOT.parent / "data"
FIXTURE_NAMES = ("mock_rooms.json", "mock_schedule.json")


def load_fixture(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not all(isinstance(item, dict) for item in data):
        raise ValueError(f"{path} must contain a JSON array of objects")
    return data


def check_backend_stopped() -> None:
    with socket.socket() as connection:
        connection.settimeout(1)
        if connection.connect_ex(("127.0.0.1", 8000)) == 0:
            raise RuntimeError(
                "Port 8000 is in use. Stop the backend with Ctrl+C before resetting."
            )


def sync_fixtures() -> tuple[list[dict], list[dict]]:
    fixtures = []
    for name in FIXTURE_NAMES:
        source = ROOT_DATA / name
        destination = ROOT / "data" / name
        source_data = load_fixture(source)
        if not destination.exists() or destination.read_bytes() != source.read_bytes():
            destination.write_bytes(source.read_bytes())
            print(f"Copied canonical fixture: {source}")
        local_data = load_fixture(destination)
        if local_data != source_data:
            raise RuntimeError(f"Fixture content still differs after copying: {destination}")
        fixtures.append(source_data)
    return fixtures[0], fixtures[1]


def database_path() -> Path:
    from app.database import DATABASE_URL

    url = make_url(DATABASE_URL)
    if url.get_backend_name() != "sqlite" or not url.database:
        raise RuntimeError("Reset requires a file-backed SQLite database.")
    configured_path = Path(url.database)
    if not configured_path.is_absolute():
        configured_path = ROOT / configured_path
    expected_path = ROOT / "campus_twin.db"
    if configured_path.resolve() != expected_path.resolve():
        raise RuntimeError(f"Refusing to delete unexpected database: {configured_path}")
    return expected_path


def verify_seeded_data(expected_rooms: list[dict], expected_schedule: list[dict]) -> None:
    from app.database import SessionLocal
    from app.models import Building, ClassSchedule, Room

    with SessionLocal() as db:
        actual_rooms = [
            {
                "id": room.id,
                "building_id": room.building_id,
                "type": room.type,
                "floor": room.floor,
                "name": room.name,
                "capacity": room.capacity,
                "occupancy": room.occupancy,
            }
            for room in db.scalars(select(Room).order_by(Room.id))
        ]
        actual_schedule = [
            {
                "class_id": entry.class_id,
                "room_id": entry.room_id,
                "student_count": entry.student_count,
                "type": entry.type,
            }
            for entry in db.scalars(select(ClassSchedule).order_by(ClassSchedule.class_id))
        ]
        actual_building_ids = set(db.scalars(select(Building.id)))

    if actual_rooms != sorted(expected_rooms, key=lambda room: room["id"]):
        raise RuntimeError("Seeded room rows do not exactly match mock_rooms.json")
    if actual_schedule != sorted(expected_schedule, key=lambda item: item["class_id"]):
        raise RuntimeError("Seeded schedule rows do not exactly match mock_schedule.json")
    expected_building_ids = {room["building_id"] for room in expected_rooms}
    if actual_building_ids != expected_building_ids:
        raise RuntimeError("Seeded buildings do not match the room fixtures")


def verify_api() -> None:
    from fastapi.testclient import TestClient
    from app.main import app
    rooms_fixture = load_fixture(ROOT / "data" / "mock_rooms.json")
    schedule_fixture = load_fixture(ROOT / "data" / "mock_schedule.json")

    with TestClient(app) as client:
        rooms_response = client.get("/rooms")
        buildings_response = client.get("/buildings")
        summary_response = client.get("/dashboard/summary")
        if any(response.status_code != 200 for response in (rooms_response, buildings_response, summary_response)):
            raise RuntimeError("A room, building, or dashboard API check failed")

        rooms = rooms_response.json()
        buildings = buildings_response.json()
        summary = summary_response.json()
        expected_building_count = len({room["building_id"] for room in rooms_fixture})
        if len(rooms) != len(rooms_fixture) or len(buildings) != expected_building_count:
            raise RuntimeError("API room/building counts do not match the fixtures")
        if summary["total_rooms"] != len(rooms_fixture):
            raise RuntimeError(f"Unexpected dashboard summary: {summary}")

        first_room = rooms_fixture[0]
        simulation = client.post(
            "/simulate/what-if",
            json={"unavailable_building_id": "academic-east"},
        )
        if simulation.status_code != 200:
            raise RuntimeError(f"Simulation API failed: {simulation.text}")

    print(
        f"API verified: {len(rooms_fixture)} rooms, "
        f"{expected_building_count} buildings, "
        f"{len(schedule_fixture)} schedule entries."
    )
    print(
        f"Dashboard: {summary['status_counts']}; "
        f"classroom building simulation: {simulation.json()['impact']}"
    )


def main() -> None:
    os.chdir(ROOT)
    check_backend_stopped()
    rooms, schedule = sync_fixtures()

    db_file = database_path()
    for path in (db_file, Path(f"{db_file}-wal"), Path(f"{db_file}-shm")):
        if path.exists():
            path.unlink()
            print(f"Removed {path.name}")

    from app.seed import seed_database

    print("Seed complete:", seed_database())
    verify_seeded_data(rooms, schedule)
    print(f"Verified {len(rooms)} rooms and {len(schedule)} schedule rows against fixtures.")
    verify_api()


if __name__ == "__main__":
    main()
