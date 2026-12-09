from pydoc import text

from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError
from src.config import config
from tenacity import retry, stop_after_attempt, retry_if_exception_type, wait_exponential
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@retry(
    stop = stop_after_attempt(5),
    wait= wait_exponential(multiplier=1, min=2, max=10),
    retry= retry_if_exception_type(OperationalError),
before_sleep=lambda retry_state: print(f"Retrying connection... Attempt {retry_state.attempt_number}")
)
def validate_and_get_engine():
    db_url : str | None = config.DATABASE_URL

    try:
        if db_url is None:
            raise ValueError("DATABASE_URL connection string is not set.")

        # no SQL logging, and no values in error messages: they hold users' mail data
        engine = create_engine(db_url, hide_parameters=True, pool_pre_ping=True, pool_size= 10)

        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))

        return engine

    except Exception as e:
        print(f"Something went wrong in the database connection : {e}")
        return None

def connect_postgres():
    try:
        logger.info("Attempting to connect to PostgreSQL database")
        engine = validate_and_get_engine()
        logger.info(f"Connected to PostgreSQL database")
        return engine
    except Exception as e:
        logger.error(f"Something went wrong in the database connection : {e}")
        raise e