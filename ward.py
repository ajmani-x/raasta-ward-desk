"""A deliberately fictional ward. Coordinates are diagram units, not GPS."""
from collections import deque

BRIDGES = {"school": "School Bridge", "market": "Market Bridge"}
POINTS = {
    "Lotus Lane": (111, 87), "Tank Street": (109, 190),
    "School Approach": (249, 140), "Clinic Junction": (507, 147),
    "North Clinic": (556, 60), "South Clinic": (639, 204),
    "Bazaar Lane": (232, 278), "Station Road": (486, 322)
}
EDGES = [
    ("Lotus Lane", "School Approach", None), ("Tank Street", "School Approach", None),
    ("School Approach", "Clinic Junction", "school"),
    ("Clinic Junction", "North Clinic", None), ("Clinic Junction", "South Clinic", None),
    ("Bazaar Lane", "Clinic Junction", "market"), ("Bazaar Lane", "Station Road", None),
    ("Station Road", "Clinic Junction", None)
]
STREETS = ["Lotus Lane", "Tank Street", "Bazaar Lane"]
CLINICS = ["North Clinic", "South Clinic"]


def paths_to_clinic(closed=None):
    neighbours = {place: [] for place in POINTS}
    for a, b, bridge in EDGES:
        if closed and closed == bridge:
            continue
        neighbours[a].append(b)
        neighbours[b].append(a)
    paths = {}
    for street in STREETS:
        queue = deque([[street]])
        seen = {street}
        while queue:
            path = queue.popleft()
            if path[-1] in CLINICS:
                paths[street] = path
                break
            for node in neighbours[path[-1]]:
                if node not in seen:
                    queue.append(path + [node])
                    seen.add(node)
    return paths


def simulate(bridge):
    if bridge not in BRIDGES:
        raise ValueError("Choose a mapped bridge.")
    paths = paths_to_clinic(bridge)
    return {"bridge": bridge, "affected": [s for s in paths_to_clinic() if s not in paths], "routes": paths}
