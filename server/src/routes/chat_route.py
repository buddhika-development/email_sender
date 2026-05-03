from flask import Blueprint, request

from src.libs.response.response_types import SUCCESS

chat_bp = Blueprint('chat', __name__)

@chat_bp.route('/health', methods=['GET'])
def chat_handle_route():
    return SUCCESS(
        "this is chat route",
        []
    )
