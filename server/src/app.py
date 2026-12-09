from datetime import timedelta

from flask import Flask
from src.config import config
from src.extension import init_extension, db_session
import logging

logger = logging.getLogger(__name__)

def create_app():
    app = Flask(__name__)

    logger.info("Building the Flask application.")
    app.config.update(
        SECRET_KEY=config.SECRET_KEY,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=config.SESSION_COOKIE_SECURE,
        PERMANENT_SESSION_LIFETIME=timedelta(days=7),
    )
    init_extension(app)
    @app.teardown_appcontext
    def shutdown_session(exception=None):
        db_session.remove()
    logger.info("Flask application is ready to serve traffic.")

    from src.routes.health.helth import health_bp
    from src.routes.auth_route import auth_bp
    from src.routes.gmail_route import gmail_bp
    from src.routes.ai_route import ai_bp
    from src.routes.categories_route import categories_bp

    app.register_blueprint(ai_bp, url_prefix='/api/ai')
    app.register_blueprint(categories_bp, url_prefix='/api/ai')
    app.register_blueprint(health_bp, url_prefix='/api/health')
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(gmail_bp, url_prefix='/api/gmail')

    return app