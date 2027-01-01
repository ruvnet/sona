"""Preserve compatibility with browsers that cannot import JSON modules."""
from pathlib import Path
import json

source = Path('dist/models/groups.json')
target = Path('dist/learn/groups.js')
data = source.read_text().strip()
assert isinstance(json.loads(data), list)
target.write_text('// Mirrored from models/groups.json for browsers without JSON module support.\nexport const groups=' + data + '\n')
