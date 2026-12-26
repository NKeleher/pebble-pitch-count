"""Checks the built app is ours, for the right watches, and not too large: `just check`."""

import json
import os
import sys
import zipfile

pbw = sys.argv[1]
size = os.path.getsize(pbw)
assert size < 4_400_000, f"PBW too large: {size} bytes"
with zipfile.ZipFile(pbw) as z:
    info = json.loads(z.read("appinfo.json"))
assert info["uuid"] == "a4f1a98d-9fc9-4fd5-8bdb-73e7d3d45fc1"
assert info["watchapp"]["watchface"] is False
assert info["targetPlatforms"] == ["emery", "gabbro"]
perms = info.get("usesPermissions", [])
assert "LocalNetwork" not in perms, f"Unexpected LocalNetwork permission: {perms}"
print(f"Verified {pbw}: {size} bytes, version {info['versionLabel']}, platforms {info['targetPlatforms']}")
