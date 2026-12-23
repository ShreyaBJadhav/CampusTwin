import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.logic.errors import NotFoundError
from app.logic.navigation import find_route
from app.main import app


client = TestClient(app)
DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def _node(node_id, name, floor=None, node_type="junction", building_id=None):
    return {
        "id": node_id,
        "type": node_type,
        "building_id": building_id,
        "floor": floor,
        "name": name,
    }


def test_find_route_uses_shortest_distance():
    graph = {
        "nodes": [_node("a", "A"), _node("b", "B"), _node("c", "C")],
        "edges": [
            {"from": "a", "to": "c", "distance_m": 9, "kind": "path"},
            {"from": "a", "to": "b", "distance_m": 2, "kind": "path"},
            {"from": "b", "to": "c", "distance_m": 3, "kind": "path"},
        ],
    }

    result = find_route(graph, "a", "c")

    assert result["path_nodes"] == ["a", "b", "c"]
    assert result["distance_m"] == 5
    assert result["duration_min"] == round(5 / 1.3 / 60, 2)
    assert result["steps"] == [
        "Start at A at campus level.",
        "Proceed to B at campus level.",
        "Proceed to C at campus level.",
    ]


def test_avoid_stairs_uses_lift_edges():
    graph = {
        "nodes": [
            _node("start", "Start", floor=1),
            _node("stair", "Stairs", floor=2, node_type="stairs"),
            _node("lift", "Lift", floor=2, node_type="lift"),
            _node("destination", "Destination", floor=2),
        ],
        "edges": [
            {"from": "start", "to": "stair", "distance_m": 1, "kind": "stairs"},
            {"from": "stair", "to": "destination", "distance_m": 1, "kind": "path"},
            {"from": "start", "to": "lift", "distance_m": 2, "kind": "lift"},
            {"from": "lift", "to": "destination", "distance_m": 2, "kind": "path"},
        ],
    }

    default_route = find_route(graph, "start", "destination")
    accessible_route = find_route(graph, "start", "destination", avoid_stairs=True)

    assert default_route["path_nodes"] == ["start", "stair", "destination"]
    assert accessible_route["path_nodes"] == ["start", "lift", "destination"]
    assert accessible_route["duration_min"] == round(4 / 1.3 / 60 + 0.25, 2)


def test_find_route_rejects_unknown_node_id():
    graph = {"nodes": [_node("known", "Known")], "edges": []}

    with pytest.raises(NotFoundError, match="node ID 'missing' was not found"):
        find_route(graph, "known", "missing")


def test_find_route_returns_clear_result_when_unreachable():
    graph = {
        "nodes": [_node("a", "A"), _node("b", "B")],
        "edges": [],
    }

    assert find_route(graph, "a", "b") == {
        "path_nodes": [],
        "distance_m": None,
        "duration_min": None,
        "steps": [],
        "message": "No route from 'a' to 'b'.",
    }


def test_find_route_same_node_is_zero_distance():
    graph = {"nodes": [_node("a", "A", floor=2)], "edges": []}

    assert find_route(graph, "a", "a") == {
        "path_nodes": ["a"],
        "distance_m": 0,
        "duration_min": 0,
        "steps": ["Start at A on floor 2."],
    }


def test_generated_graph_contains_every_room_and_is_connected_from_main_gate():
    rooms = json.loads((DATA_DIR / "mock_rooms.json").read_text(encoding="utf-8"))
    graph = json.loads((DATA_DIR / "navigation_graph.json").read_text(encoding="utf-8"))
    nodes_by_id = {node["id"]: node for node in graph["nodes"]}

    assert {room["id"] for room in rooms} <= set(nodes_by_id)
    assert all(nodes_by_id[room["id"]]["type"] == "room" for room in rooms)

    adjacency = {node_id: set() for node_id in nodes_by_id}
    for edge in graph["edges"]:
        adjacency[edge["from"]].add(edge["to"])
        adjacency[edge["to"]].add(edge["from"])
    reached = {"main-gate"}
    pending = ["main-gate"]
    while pending:
        for neighbor in adjacency[pending.pop()]:
            if neighbor not in reached:
                reached.add(neighbor)
                pending.append(neighbor)

    assert reached == set(nodes_by_id)
    for edge in graph["edges"]:
        if edge["kind"] == "stairs":
            matching_lift = next(
                candidate
                for candidate in graph["edges"]
                if candidate["kind"] == "lift"
                and candidate["from"] == edge["from"].replace("-stairs", "-lift")
            )
            assert edge["distance_m"] > matching_lift["distance_m"]


def test_navigation_graph_endpoint_returns_generated_graph():
    response = client.get("/navigation/graph")

    assert response.status_code == 200
    assert response.json()["nodes"][0]["id"] == "main-gate"


def test_navigation_route_endpoint_returns_route():
    response = client.post(
        "/navigation/route",
        json={"from_id": "main-gate", "to_id": "acad-east-sem-301"},
    )

    assert response.status_code == 200
    assert response.json()["path_nodes"][-1] == "acad-east-sem-301"


def test_navigation_route_endpoint_unknown_id_returns_404():
    response = client.post(
        "/navigation/route",
        json={"from_id": "main-gate", "to_id": "missing-node"},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "node ID 'missing-node' was not found"}


def test_navigation_route_endpoint_invalid_input_returns_400():
    response = client.post(
        "/navigation/route",
        json={"from_id": "main-gate", "to_id": "acad-east-sem-301", "avoid_stairs": "yes"},
    )

    assert response.status_code == 400
    assert "avoid_stairs" in response.json()["detail"]
