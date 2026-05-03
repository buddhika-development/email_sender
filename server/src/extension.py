import logging
from src.services.database.postgres import connect_postgres
from sqlalchemy.orm import sessionmaker, scoped_session

logging.basicConfig(level=logging.INFO)
logger= logging.getLogger(__name__)

db_engine = None
db_session = scoped_session(sessionmaker())

def init_extension():
    global db_engine, db_session

    # create database connection
    db_engine = connect_postgres()
    db_session = scoped_session(sessionmaker(bind=db_engine))
    logger.info("Database successfully initialized")