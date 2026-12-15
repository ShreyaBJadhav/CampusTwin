import json
import random
from pathlib import Path


SEED = 20261124
BUILDING_FLOORS = {
    "academic-east": 4,
    "academic-west": 3,
    "science-west": 3,
    "laboratory-block": 3,
    "library-building": 3,
    "administration": 2,
}

ROOT = Path(__file__).resolve().parents[2]
ROLE_B = ROOT / "Role-B"


def room(
    room_id: str,
    building_id: str,
    room_type: str,
    floor: int,
    name: str,
    capacity: int,
) -> dict:
    return {
        "id": room_id,
        "building_id": building_id,
        "type": room_type,
        "floor": floor,
        "name": name,
        "capacity": capacity,
        "occupancy": 0,
    }


def generate_rooms() -> list[dict]:
    rng = random.Random(SEED)
    rooms: list[dict] = []
    alternate_lab_index = 0

    abbreviations = {
        "academic-east": "acad-east",
        "academic-west": "acad-west",
        "science-west": "sci-west",
        "laboratory-block": "lab-block",
    }

    for building_id in ("academic-east", "academic-west", "science-west"):
        prefix = abbreviations[building_id]
        floors = BUILDING_FLOORS[building_id]
        for floor in range(1, floors + 1):
            for number in range(1, 5):
                capacity = rng.randint(30, 60)
                name = f"Classroom {floor}{number:02d}"
                room_id = f"{prefix}-cr-{floor}{number:02d}"
                rooms.append(room(room_id, building_id, "classroom", floor, name, capacity))
            for number in range(1, 3):
                # Keep most alternate labs at 30 seats, while reserving four
                # capacity-limited labs for partial failure during outages.
                capacity = 24 if alternate_lab_index < 4 else 30
                alternate_lab_index += 1
                name = (
                    f"{'Physics' if number == 1 else 'Chemistry'} Lab "
                    f"{floor}{number:02d}"
                )
                room_id = f"{prefix}-lab-{floor}{number:02d}"
                rooms.append(room(room_id, building_id, "lab", floor, name, capacity))
            capacity = 150 if floor == 1 else rng.randint(60, 100)
            name = f"Seminar Hall {floor}{'A' if floor == 1 else 'B'}"
            rooms.append(
                room(
                    f"{prefix}-sem-{floor}01",
                    building_id,
                    "seminar_hall",
                    floor,
                    name,
                    capacity,
                )
            )

    prefix = "lab-block"
    for floor in range(1, 4):
        for number in range(1, 4):
            capacity = 30 if number == 1 else rng.randint(30, 60)
            rooms.append(
                room(
                    f"{prefix}-cr-{floor}{number:02d}",
                    "laboratory-block",
                    "classroom",
                    floor,
                    f"Classroom {floor}{number:02d}",
                    capacity,
                )
            )
        for number in range(1, 3):
            capacity = 30
            name = f"{'Biology' if number == 1 else 'Engineering'} Lab {floor}{number:02d}"
            rooms.append(
                room(
                    f"{prefix}-lab-{floor}{number:02d}",
                    "laboratory-block",
                    "lab",
                    floor,
                    name,
                    capacity,
                )
            )

    library_specs = (
        ("reading", "Reading Hall", 120),
        ("quiet", "Quiet Room", 40),
        ("study", "Study Room", 60),
    )
    for floor in range(1, 4):
        for index, (suffix, base_name, capacity) in enumerate(library_specs, start=1):
            rooms.append(
                room(
                    f"lib-{suffix}-{floor}{index:02d}",
                    "library-building",
                    "library",
                    floor,
                    f"{base_name} {floor}{index:02d}",
                    rng.randint(max(20, capacity - 20), min(120, capacity + 20)),
                )
            )
        rooms.append(
            room(
                f"lib-digital-{floor}01",
                "library-building",
                "library",
                floor,
                f"Digital Library {floor}01",
                rng.randint(40, 120),
            )
        )

    for floor in range(1, 3):
        specs = (
            ("reception", "Reception", 40),
            ("office", "Faculty Office", 20),
            ("meeting", "Meeting Room", 24),
            ("conference", "Conference Hall", 40),
        )
        for index, (suffix, name, capacity) in enumerate(specs, start=1):
            rooms.append(
                room(
                    f"admin-{suffix}-{floor}{index:02d}",
                    "administration",
                    "admin",
                    floor,
                    f"{name} {floor}{index:02d}",
                    rng.randint(max(8, capacity - 12), min(40, capacity)),
                )
            )

    occupancy_order = list(range(len(rooms)))
    rng.shuffle(occupancy_order)
    overloaded = set(occupancy_order[:8])
    for index, item in enumerate(rooms):
        if index in overloaded:
            item["occupancy"] = min(
                item["capacity"] + 2,
                int(item["capacity"] * 0.97),
            )
            if item["occupancy"] <= item["capacity"]:
                item["occupancy"] = item["capacity"] + 1
            continue
        ratio = rng.choice((0.25, 0.55, 0.82))
        item["occupancy"] = max(0, int(item["capacity"] * ratio))

    return rooms


def generate_schedule(rooms: list[dict]) -> list[dict]:
    schedule: list[dict] = []

    east_classrooms = sorted(
        (
            room for room in rooms
            if room["building_id"] == "academic-east" and room["type"] == "classroom"
        ),
        key=lambda item: item["id"],
    )
    lab_block_labs = sorted(
        (
            room for room in rooms
            if room["building_id"] == "laboratory-block" and room["type"] == "lab"
        ),
        key=lambda item: item["id"],
    )
    seminar_halls = sorted(
        (
            room for room in rooms
            if room["type"] == "seminar_hall"
        ),
        key=lambda item: item["id"],
    )

    for index in range(37):
        target = east_classrooms[index % len(east_classrooms)]
        schedule.append({
            "class_id": f"class-{index + 1:03d}",
            "room_id": target["id"],
            "student_count": min(target["capacity"], 28 + (index % 33)),
            "type": "classroom",
        })

    for index in range(20):
        target = lab_block_labs[index % len(lab_block_labs)]
        schedule.append({
            "class_id": f"lab-{index + 1:03d}",
            "room_id": target["id"],
            "student_count": 30,
            "type": "lab",
        })

    for index, target in enumerate(seminar_halls[:3], start=1):
        schedule.append({
            "class_id": f"seminar-{index:03d}",
            "room_id": target["id"],
            "student_count": min(target["capacity"], 55),
            "type": "seminar_hall",
        })

    return schedule


def write_fixtures() -> None:
    rooms = generate_rooms()
    schedule = generate_schedule(rooms)

    destinations = (
        ROOT / "data",
        ROLE_B / "data",
        ROOT / "campus twin" / "public" / "data",
    )
    for destination in destinations:
        destination.mkdir(parents=True, exist_ok=True)
        (destination / "mock_rooms.json").write_text(
            json.dumps(rooms, indent=2) + "\n",
            encoding="utf-8",
        )
        (destination / "mock_schedule.json").write_text(
            json.dumps(schedule, indent=2) + "\n",
            encoding="utf-8",
        )

    print(
        f"Wrote {len(rooms)} rooms and {len(schedule)} schedule entries "
        f"(seed {SEED})."
    )


if __name__ == "__main__":
    write_fixtures()
