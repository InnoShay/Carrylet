# Read by dmgbuild: the icons sit either side of the arrow drawn in background.png.
import os

app = os.environ["APP"]
files = [app]
symlinks = {"Applications": "/Applications"}
background = os.environ["BACKGROUND"]
format = "UDZO"
window_rect = ((200, 200), (660, 400))
default_view = "icon-view"
icon_size = 112
icon_locations = {os.path.basename(app): (170, 190), "Applications": (490, 190)}
