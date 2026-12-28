"""Assemble unscaled Playwright captures from stdin or the six M3.5 smoke panels."""
import base64
from io import BytesIO
import json
from pathlib import Path
import sys
from PIL import Image

target = Path(sys.argv[1])
if sys.argv[2:] == ['--m35']:
    folder = Path(__file__).resolve().parents[1] / 'test-results'
    captures = [folder / f'm35-panel-{index}.png' for index in range(1, 7)]
else:
    captures = [BytesIO(base64.b64decode(data, validate=True)) for data in json.load(sys.stdin)]
assert len(captures) in (4,6)
rows = len(captures)//2
gap = 16
for i, data in enumerate(captures):
    with Image.open(data) as capture:
        if i == 0:
            width, height = capture.size
            sheet = Image.new("RGB", (2*width+gap*3, rows*height+gap*(rows+1)), "#0e1017")
        assert capture.size == (width, height)
        sheet.paste(capture, (gap + i%2 * (width+gap), gap + i//2 * (height+gap)))
target.parent.mkdir(parents=True, exist_ok=True)
sheet.save(target)
print("2 x", rows, "PNG", target)
