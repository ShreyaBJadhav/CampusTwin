import heapq
import math
from numbers import Real

from .errors import NotFoundError


def _floor_phrase(floor: object) -> str:
    if isinstance(floor, int) and not isinstance(floor, bool):
        return f"on floor {floor}"
    return "at campus level"


def find_route(
    graph: dict,
    from_id: str,
    to_id: str,
    avoid_stairs: bool = False,
) -> dict:
    if not isinstance(graph, dict):
        raise TypeError("graph must be a dictionary")
    nodes = graph.get("nodes")
    edges = graph.get("edges")
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise ValueError("graph must contain nodes and edges lists")

    nodes_by_id: dict[str, dict] = {}
    for node in nodes:
        if not isinstance(node, dict) or not isinstance(node.get("id"), str):
            raise ValueError("each graph node must have a string ID")
        node_id = node["id"]
        if node_id in nodes_by_id:
            raise ValueError(f"duplicate node ID {node_id!r}")
        if not isinstance(node.get("name"), str):
            raise ValueError(f"node {node_id!r} must have a name")
        nodes_by_id[node_id] = node

    for node_id in (from_id, to_id):
        if node_id not in nodes_by_id:
            raise NotFoundError(f"node ID {node_id!r} was not found")

    adjacency: dict[str, list[tuple[str, float, str]]] = {
        node_id: [] for node_id in nodes_by_id
    }
    for edge in edges:
        if not isinstance(edge, dict):
            raise ValueError("each graph edge must be a dictionary")
        start = edge.get("from")
        end = edge.get("to")
        distance = edge.get("distance_m")
        kind = edge.get("kind")
        if start not in nodes_by_id or end not in nodes_by_id:
            raise ValueError("graph edge references an unknown node")
        if (
            isinstance(distance, bool)
            or not isinstance(distance, Real)
            or not math.isfinite(distance)
            or distance < 0
        ):
            raise ValueError("edge distance_m must be a finite non-negative number")
        if not isinstance(kind, str):
            raise ValueError("edge kind must be a string")
        if avoid_stairs and kind == "stairs":
            continue
        adjacency[start].append((end, float(distance), kind))
        adjacency[end].append((start, float(distance), kind))

    distances = {node_id: math.inf for node_id in nodes_by_id}
    previous: dict[str, str] = {}
    previous_edge: dict[str, tuple[str, float, str]] = {}
    distances[from_id] = 0.0
    pending = [(0.0, from_id)]

    while pending:
        distance_so_far, current = heapq.heappop(pending)
        if distance_so_far != distances[current]:
            continue
        if current == to_id:
            break
        for neighbor, edge_distance, kind in adjacency[current]:
            candidate = distance_so_far + edge_distance
            if candidate < distances[neighbor]:
                distances[neighbor] = candidate
                previous[neighbor] = current
                previous_edge[neighbor] = (current, edge_distance, kind)
                heapq.heappush(pending, (candidate, neighbor))

    if math.isinf(distances[to_id]):
        return {
            "path_nodes": [],
            "distance_m": None,
            "duration_min": None,
            "steps": [],
            "message": f"No route from {from_id!r} to {to_id!r}.",
        }

    path_nodes = [to_id]
    while path_nodes[-1] != from_id:
        path_nodes.append(previous[path_nodes[-1]])
    path_nodes.reverse()

    floor_changes = 0
    for node_id in path_nodes[1:]:
        edge = previous_edge[node_id]
        if edge[2] in {"stairs", "lift"}:
            from_floor = nodes_by_id[edge[0]].get("floor")
            to_floor = nodes_by_id[node_id].get("floor")
            if (
                isinstance(from_floor, int)
                and not isinstance(from_floor, bool)
                and isinstance(to_floor, int)
                and not isinstance(to_floor, bool)
            ):
                floor_changes += abs(to_floor - from_floor)

    walking_minutes = distances[to_id] / 1.3 / 60
    duration_min = walking_minutes + floor_changes * 15 / 60
    steps = []
    for index, node_id in enumerate(path_nodes):
        node = nodes_by_id[node_id]
        place = f"{node['name']} {_floor_phrase(node.get('floor'))}"
        if index == 0:
            steps.append(f"Start at {place}.")
        else:
            steps.append(f"Proceed to {place}.")

    return {
        "path_nodes": path_nodes,
        "distance_m": round(distances[to_id], 2),
        "duration_min": round(duration_min, 2),
        "steps": steps,
    }
