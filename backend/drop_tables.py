import os
import psycopg2
from urllib.parse import urlparse
from dotenv import load_dotenv

load_dotenv()
url = os.environ.get("DATABASE_URL")
print("Connecting to Neon DB...")
conn = psycopg2.connect(url)
conn.autocommit = True
cur = conn.cursor()
print("Dropping public schema...")
cur.execute("DROP SCHEMA public CASCADE;")
cur.execute("CREATE SCHEMA public;")
cur.execute("GRANT ALL ON SCHEMA public TO public;")
print("Done dropping tables.")
cur.close()
conn.close()
