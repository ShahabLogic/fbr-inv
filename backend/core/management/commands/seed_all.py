from django.core.management.base import BaseCommand

from core.seeding import seed_demo


class Command(BaseCommand):
    help = "Load FBR masters + demo tenants/data (idempotent)"

    def handle(self, *args, **opts):
        res = seed_demo()
        self.stdout.write(self.style.SUCCESS(f"Seeded: {res}"))
