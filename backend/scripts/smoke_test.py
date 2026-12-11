"""Post-deployment smoke test: is the LIVE backend healthy and safely configured?

    python scripts/smoke_test.py https://applymate-api.onrender.com --origin https://applymate.vercel.app

Read-only: it creates no users and no data, and needs no secrets.
Exit code 0 = every check passed (usable in CI after a deploy).
The first request may take ~60 s on a free Render service that was asleep.
"""

import argparse
import sys

import httpx

try:
    # Verify HTTPS with the operating system's certificate store (like browsers and curl do).
    # Needed on machines where antivirus/corporate proxies re-sign HTTPS. Verification stays ON.
    import truststore

    truststore.inject_into_ssl()
except ImportError:
    pass


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("base_url", help="Backend URL, e.g. https://applymate-api.onrender.com")
    parser.add_argument("--origin", required=True, help="Frontend URL that must be allowed by CORS")
    args = parser.parse_args()
    api = args.base_url.rstrip("/") + "/api/v1"
    failures = 0

    def check(name: str, ok: bool, detail: str = "") -> None:
        nonlocal failures
        failures += not ok
        print(f"{'PASS' if ok else 'FAIL'}  {name}{f'  ({detail})' if detail else ''}")

    with httpx.Client(timeout=90, follow_redirects=False) as client:
        health = client.get(f"{api}/health")  # long timeout: may wake a sleeping free instance
        body = health.json() if health.headers.get("content-type", "").startswith("application/json") else {}
        check("health endpoint answers 200", health.status_code == 200, f"status {health.status_code}")
        check("database reachable", body.get("status") == "ok", str(body.get("status")))
        # The public health check must not reveal infrastructure details (those are admin-only).
        check("health reveals nothing else", set(body) == {"status"}, ", ".join(sorted(body)))
        check("request id header", bool(health.headers.get("x-request-id")))
        check("HSTS header", "max-age" in health.headers.get("strict-transport-security", ""))
        check("nosniff header", health.headers.get("x-content-type-options") == "nosniff")

        protected = client.get(f"{api}/applications")
        check("protected routes need a login", protected.status_code == 401, f"status {protected.status_code}")
        admin = client.get(f"{api}/admin/dashboard")
        check("admin APIs need an admin login", admin.status_code == 401, f"status {admin.status_code}")

        docs = client.get(args.base_url.rstrip("/") + "/docs")
        check("API docs hidden in production", docs.status_code == 404, f"status {docs.status_code}")

        preflight = client.options(
            f"{api}/auth/login",
            headers={"Origin": args.origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"},
        )
        check("CORS allows the frontend", preflight.headers.get("access-control-allow-origin") == args.origin)
        evil = client.options(f"{api}/auth/login", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
        check("CORS blocks other sites", "access-control-allow-origin" not in evil.headers)

    print(f"\n{'All checks passed.' if failures == 0 else f'{failures} check(s) failed.'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
