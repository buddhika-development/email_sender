from flask import Flask
from src.extension import init_extension, db_session
import logging

logger = logging.getLogger(__name__)

def create_app():
    app = Flask(__name__)

    logger.info("Building the Flask application.")
    init_extension()
    @app.teardown_appcontext
    def shutdown_session(exception=None):
        if db_session:
            db_session.remove()
    logger.info("Flask application is ready to serve traffic.")

    from src.routes.health.helth import health_bp
    from src.routes.chat_route import chat_bp

    app.register_blueprint(health_bp, url_prefix='/api/health')
    app.register_blueprint(chat_bp, url_prefix='/api/chat')

    return app