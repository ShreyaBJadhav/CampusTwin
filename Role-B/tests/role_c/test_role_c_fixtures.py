import json
from pathlib import Path

from app.logic.utilization import calculate_utilization
from app.logic.simulate import run_what_if


DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def load_fixture(name: str) -> list[dict]:
    with (DATA_DIR / name).open(encoding="utf-8") as fixture_file:
        return json.load(fixture_file)


def test_labs_are_fewer_than_classrooms_overall_and_per_building():
    rooms = load_fixture("mock_rooms.json")
    classrooms = [room for room in rooms if room["type"] == "classroom"]
    labs = [room for room in rooms if room["type"] == "lab"]

    assert len(labs) < len(classrooms)
    lab_statuses = {calculate_utilization(room)["status"] for room in labs}
    assert "low" in lab_statuses
    assert "high" in lab_statuses
    for building_id in {room["building_id"] for room in labs}:
        building_classrooms = [
            room
            for room in classrooms
            if room["building_id"] == building_id
        ]
        building_labs = [
            room for room in labs if room["building_id"] == building_id
        ]
        assert len(building_labs) < len(building_classrooms)


def test_room_and_class_ids_are_unique_strings():
    rooms = load_fixture("mock_rooms.json")
    schedule = load_fixture("mock_schedule.json")
    room_ids = [room["id"] for room in rooms]
    class_ids = [entry["class_id"] for entry in schedule]
    assert all(isinstance(identifier, str) for identifier in room_ids)
    assert all(isinstance(identifier, str) for identifier in class_ids)
    assert len(room_ids) == len(set(room_ids))
    assert len(class_ids) == len(set(class_ids))


def test_every_schedule_room_exists_and_has_matching_type():
    rooms = load_fixture("mock_rooms.json")
    schedule = load_fixture("mock_schedule.json")
    rooms_by_id = {room["id"]: room for room in rooms}

    assert all(entry["room_id"] in rooms_by_id for entry in schedule)
    assert all(
        entry["type"] == rooms_by_id[entry["room_id"]]["type"]
        for entry in schedule
    )


def test_room_floors_and_academic_building_layout():
    rooms = load_fixture("mock_rooms.json")
    building_floors = {
        "academic-east": 4,
        "academic-west": 3,
        "science-west": 3,
        "laboratory-block": 3,
        "library-building": 3,
        "administration": 2,
    }

    for room in rooms:
        assert isinstance(room["floor"], int)
        assert isinstance(room["name"], str)
        assert 1 <= room["floor"] <= building_floors[room["building_id"]]

    schedule = load_fixture("mock_schedule.json")
    assert 50 <= len(schedule) <= 70
    rooms_by_id = {room["id"]: room for room in rooms}
    for entry in schedule:
        assert entry["student_count"] <= rooms_by_id[entry["room_id"]]["capacity"]

    for building_id in ("academic-east", "academic-west", "science-west"):
        building_rooms = [room for room in rooms if room["building_id"] == building_id]
        for floor in range(1, building_floors[building_id] + 1):
            floor_rooms = [room for room in building_rooms if room["floor"] == floor]
            assert sum(room["type"] == "classroom" for room in floor_rooms) == 4
            assert sum(room["type"] == "lab" for room in floor_rooms) == 2
            assert sum(room["type"] == "seminar_hall" for room in floor_rooms) == 1


def test_lab_outage_keeps_most_lab_students_placeable():
    rooms = load_fixture("mock_rooms.json")
    schedule = load_fixture("mock_schedule.json")
    result = run_what_if(
        rooms,
        schedule,
        unavailable_building_id="laboratory-block",
    )
    affected = result["impact"]["students_affected"]
    unplaced = result["impact"]["students_unplaced"]

    assert affected == 600
    assert 0.10 <= unplaced / affected <= 0.25
