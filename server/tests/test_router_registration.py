from routers.bands import router as bands_router
from routers.daw import router as daw_router
from routers.songs import router as songs_router


def route_signatures(router):
    return {
        (method, route.path)
        for route in router.routes
        for method in route.methods
        if method in {"GET", "POST", "PUT", "DELETE"}
    }


def test_songs_router_preserves_existing_routes():
    assert route_signatures(songs_router) == {
        ("POST", "/api/songs/"),
        ("GET", "/api/songs/"),
        ("GET", "/api/songs/{song_id}"),
        ("PUT", "/api/songs/{song_id}"),
        ("DELETE", "/api/songs/{song_id}"),
    }


def test_daw_router_preserves_existing_routes():
    assert route_signatures(daw_router) == {
        ("POST", "/api/daw/projects/"),
        ("GET", "/api/daw/projects/"),
        ("GET", "/api/daw/projects/{project_id}"),
        ("PUT", "/api/daw/projects/{project_id}"),
        ("DELETE", "/api/daw/projects/{project_id}"),
        ("POST", "/api/daw/projects/{project_id}/tracks/"),
        ("GET", "/api/daw/projects/{project_id}/tracks/"),
        ("GET", "/api/daw/tracks/{track_id}"),
        ("GET", "/api/daw/tracks/{track_id}/audio"),
        ("PUT", "/api/daw/tracks/{track_id}"),
        ("PUT", "/api/daw/tracks/{track_id}/audio"),
        ("DELETE", "/api/daw/tracks/{track_id}"),
    }


def test_bands_router_exposes_the_management_endpoints():
    assert route_signatures(bands_router) == {
        ("GET", "/api/bands/instruments/"),
        ("POST", "/api/bands/instruments/"),
        ("GET", "/api/bands/musicians/"),
        ("POST", "/api/bands/musicians/"),
        ("PUT", "/api/bands/musicians/{musician_id}"),
        ("DELETE", "/api/bands/musicians/{musician_id}"),
        ("GET", "/api/bands/events/"),
        ("POST", "/api/bands/events/"),
        ("GET", "/api/bands/events/{event_id}"),
        ("PUT", "/api/bands/events/{event_id}"),
        ("DELETE", "/api/bands/events/{event_id}"),
        ("PUT", "/api/bands/events/{event_id}/assignments"),
        ("POST", "/api/bands/events/{event_id}/assignments/{assignment_id}/substitute"),
        ("POST", "/api/bands/events/{event_id}/assignments/{assignment_id}/substitute/retry-email"),
        ("POST", "/api/bands/events/{event_id}/assignments/{assignment_id}/cancel"),
        ("GET", "/api/bands/substitutions/pending"),
        ("POST", "/api/bands/substitutions/{assignment_id}/respond"),
        ("GET", "/api/bands/substitutions/rsvp"),
        ("GET", "/api/bands/events/{event_id}/notifications/preview"),
        ("POST", "/api/bands/events/{event_id}/notifications"),
        ("GET", "/api/bands/rsvp"),
    }
