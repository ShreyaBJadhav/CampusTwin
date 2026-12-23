import json
from pathlib import Path

from app.logic.simulate import run_what_if


def print_scenario(title: str, rooms: list[dict], schedule: list[dict], **outage) -> None:
    result = run_what_if(rooms, schedule, **outage)
    impact = result["impact"]

    print(f"\n{title}")
    if "unavailable_room_id" in outage:
        print(f"Outage: room {outage['unavailable_room_id']}")
    else:
        print(f"Outage: building {outage['unavailable_building_id']}")
    print(
        f"Affected: {result['affected_count']} classes; "
        f"Reallocated: {len(result['reallocated'])}; "
        f"Failed: {len(result['failed'])}"
    )
    print(
        f"Students: {impact['students_reallocated']}/"
        f"{impact['students_affected']} placed "
        f"({impact['reallocation_rate']:.1%}); "
        f"{impact['students_unplaced']} unplaced"
    )
    if result["reallocated"]:
        print(
            "Reallocated: "
            + ", ".join(
                f"{item['class_id']}->{item['new_room_id']}"
                for item in result["reallocated"]
            )
        )
    if result["failed"]:
        print(
            "Failed: "
            + ", ".join(
                f"{item['class_id']} ({item['detail']})"
                for item in result["failed"]
            )
        )


def main() -> None:
    data_dir = Path(__file__).parent / "data"
    rooms = json.loads((data_dir / "mock_rooms.json").read_text(encoding="utf-8"))
    schedule = json.loads((data_dir / "mock_schedule.json").read_text(encoding="utf-8"))

    first_classroom = next(room for room in rooms if room["type"] == "classroom")
    first_lab = next(room for room in rooms if room["type"] == "lab")
    first_seminar = next(room for room in rooms if room["type"] == "seminar_hall")

    print_scenario(
        "1. Single classroom outage",
        rooms,
        schedule,
        unavailable_room_id=first_classroom["id"],
    )
    print_scenario(
        "2. Classroom-building outage",
        rooms,
        schedule,
        unavailable_building_id="academic-east",
    )
    print_scenario(
        "3. Lab outage",
        rooms,
        schedule,
        unavailable_building_id="laboratory-block",
    )
    print_scenario(
        "4. Seminar hall outage",
        rooms,
        schedule,
        unavailable_room_id=first_seminar["id"],
    )


if __name__ == "__main__":
    main()
