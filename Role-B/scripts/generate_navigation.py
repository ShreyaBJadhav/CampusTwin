import json
from pathlib import Path


BUILDINGS = (
    ("academic-east", "Academic East"),
    ("academic-west", "Academic West"),
    ("science-west", "Science West"),
    ("laboratory-block", "Laboratory Block"),
    ("library-building", "Library"),
    ("administration", "Administration"),
)

ROLE_B = Path(__file__).resolve().parents[1]


def _node(
    node_id: str,
    node_type: str,
    building_id: str | None,
    floor: int | None,
    name: str,
) -> dict:
    return {
        "id": node_id,
        "type": node_type,
        "building_id": building_id,
        "floor": floor,
        "name": name,
    }


def _edge(from_id: str, to_id: str, distance_m: float, kind: str) -> dict:
    return {
        "from": from_id,
        "to": to_id,
        "distance_m": distance_m,
        "kind": kind,
    }


def generate_navigation_graph(rooms: list[dict]) -> dict:
    nodes = [
        _node("main-gate", "gate", None, None, "Main Gate"),
        _node("central-quad", "junction", None, None, "Central Quad"),
    ]
    edges = [_edge("main-gate", "central-quad", 45, "path")]

    rooms_by_building: dict[str, list[dict]] = {
        building_id: [] for building_id, _ in BUILDINGS
    }
    for room in rooms:
        building_id = room["building_id"]
        if building_id not in rooms_by_building:
            raise ValueError(f"unknown building ID {building_id!r}")
        rooms_by_building[building_id].append(room)

    for building_index, (building_id, building_name) in enumerate(BUILDINGS):
        building_rooms = sorted(
            rooms_by_building[building_id],
            key=lambda room: (room["floor"], room["id"]),
        )
        if not building_rooms:
            raise ValueError(f"building {building_id!r} has no rooms")
        floors = sorted({room["floor"] for room in building_rooms})
        if floors != list(range(1, floors[-1] + 1)):
            raise ValueError(f"building {building_id!r} has non-contiguous floors")

        entrance_id = f"{building_id}-entrance"
        nodes.append(
            _node(
                entrance_id,
                "entrance",
                building_id,
                1,
                f"{building_name} Entrance",
            )
        )
        edges.append(
            _edge("central-quad", entrance_id, 20 + building_index * 3, "path")
        )

        for floor in floors:
            corridor_id = f"{building_id}-floor-{floor}-corridor"
            stairs_id = f"{building_id}-floor-{floor}-stairs"
            lift_id = f"{building_id}-floor-{floor}-lift"
            nodes.extend(
                (
                    _node(
                        corridor_id,
                        "junction",
                        building_id,
                        floor,
                        f"{building_name} Floor {floor} Corridor",
                    ),
                    _node(
                        stairs_id,
                        "stairs",
                        building_id,
                        floor,
                        f"{building_name} Stairs - Floor {floor}",
                    ),
                    _node(
                        lift_id,
                        "lift",
                        building_id,
                        floor,
                        f"{building_name} Lift - Floor {floor}",
                    ),
                )
            )
            if floor == 1:
                edges.append(_edge(entrance_id, corridor_id, 4, "path"))
            edges.extend(
                (
                    _edge(corridor_id, stairs_id, 4, "path"),
                    _edge(corridor_id, lift_id, 5, "path"),
                )
            )
            for room in building_rooms:
                if room["floor"] == floor:
                    nodes.append(
                        _node(
                            room["id"],
                            "room",
                            building_id,
                            floor,
                            room["name"],
                        )
                    )
                    edges.append(_edge(corridor_id, room["id"], 8, "path"))

            if floor < floors[-1]:
                next_stairs_id = f"{building_id}-floor-{floor + 1}-stairs"
                next_lift_id = f"{building_id}-floor-{floor + 1}-lift"
                edges.extend(
                    (
                        _edge(stairs_id, next_stairs_id, 18, "stairs"),
                        _edge(lift_id, next_lift_id, 4, "lift"),
                    )
                )

    return {"nodes": nodes, "edges": edges}


def write_navigation_graph() -> None:
    with (ROLE_B / "data" / "mock_rooms.json").open(encoding="utf-8") as file:
        rooms = json.load(file)
    graph = generate_navigation_graph(rooms)
    output = ROLE_B / "data" / "navigation_graph.json"
    output.write_text(json.dumps(graph, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(graph['nodes'])} navigation nodes and {len(graph['edges'])} edges.")


if __name__ == "__main__":
    write_navigation_graph()
