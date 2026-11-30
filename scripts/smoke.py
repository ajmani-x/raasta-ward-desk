"""Exercise the exposed service in a fresh disposable drill room."""
import json
import os
from urllib.request import Request, urlopen

base=os.getenv("BASE_URL","http://127.0.0.1:8765")
def call(path,data=None):
    with urlopen(Request(base+path,data=None if data is None else json.dumps(data).encode()),timeout=15) as res:
        return json.load(res)
room="/api/rooms/"+call("/api/rooms",{})["room"]
assert call("/health")["ok"]
assert call("/api/simulate/school")["affected"]==["Lotus Lane","Tank Street"]
assert call("/api/simulate/market")["affected"]==[]
call(room+"/report",dict(id="smoke",bridge="school",observation="A van turned back",observed="Ten minutes ago",lang="en"))
call(room+"/assign",dict(id="smoke-inspection",bridge="school"))
call(room+"/close",dict(id="smoke-inspection",finding="Van crossed",observed="11 am"))
assert call(room)["inspections"][0]["closed"]
call(room+"/reset",dict(confirm="RESET"))
print("PASS: service, graph, room, report, assignment, finding and reset")
