from flask import Blueprint, jsonify, request
from src.libs.response.response_types import SUCCESS

health_bp = Blueprint('health', __name__)

@health_bp.route('/', methods=['GET'])
def health_route_handler():
    return SUCCESS(
        'Health router works successfully!',
        []
    )