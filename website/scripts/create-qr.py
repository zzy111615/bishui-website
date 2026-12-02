"""Create printable PNG/SVG QR codes for a verified public website URL."""

import argparse
import html
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageDraw
from reportlab.graphics.barcode import qrencoder


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Verified public HTTPS URL")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "outputs" / "liuhu-website-qr")
    args = parser.parse_args()
    parsed = urlparse(args.url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        parser.error("Provide the verified public HTTPS URL without embedded credentials.")

    code = qrencoder.QRCode(None, qrencoder.QRErrorCorrectLevel.M)
    code.addData(args.url)
    code.make()
    quiet = 4
    scale = 16
    size = code.getModuleCount() + 2 * quiet
    image = Image.new("RGB", (size * scale, size * scale), "white")
    draw = ImageDraw.Draw(image)
    squares = []
    for row in range(code.getModuleCount()):
        for column in range(code.getModuleCount()):
            if not code.isDark(row, column):
                continue
            x, y = column + quiet, row + quiet
            draw.rectangle((x * scale, y * scale, (x + 1) * scale - 1, (y + 1) * scale - 1), fill="black")
            squares.append(f"M{x} {y}h1v1h-1z")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    png = args.output.with_suffix(".png")
    svg = args.output.with_suffix(".svg")
    image.save(png, optimize=True)
    svg.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'width="{size * scale}" height="{size * scale}" shape-rendering="crispEdges">'
        f'<title>{html.escape(args.url)}</title><rect width="100%" height="100%" fill="white"/>'
        f'<path d="{"".join(squares)}" fill="black"/></svg>\n',
        encoding="utf-8",
    )
    print(f"URL: {args.url}")
    print(f"PNG: {png}")
    print(f"SVG: {svg}")


if __name__ == "__main__":
    main()
