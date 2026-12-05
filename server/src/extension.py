import logging
from flask_alembic import Alembic
from src.services.database.models import Base
from src.services.database.postgres import connect_postgres
from sqlalchemy.orm import sessionmaker, scoped_session

logging.basicConfig(level=logging.INFO)
logger= logging.getLogger(__name__)

db_engine = None
db_session = scoped_session(sessionmaker())

def init_extension(app):
    global db_engine

    # create database connection
    db_engine = connect_postgres()
    # configure, don't replace: other modules have already imported db_session
    db_session.configure(bind=db_engine)
    logger.info("Database successfully initialized")

    # migrations: adds the "flask db" commands, files live in src/migrations
    Alembic(metadatas=Base.metadata, engines=db_engine).init_app(app)