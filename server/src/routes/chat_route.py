import json
from flask import Blueprint, request, Response
from src.libs.response.response_types import SUCCESS
from src.services.llms.deepseek import DeepSeekService

chat_bp = Blueprint('chat', __name__)

@chat_bp.route('/', methods=['GET', 'POST'])
def chat_health_route():
    return SUCCESS(
        "Chat route work successfully",
        []
    )

@chat_bp.route('/', methods=['POST'])
def structured_chat_handle_route():
    payload = request.get_json(silent= True)
    llm = DeepSeekService().get_writer_structure_model()
    response = llm.invoke(payload.get('message'))

    return {
        "response": response.content,
        "status" : "success"
    }, 200


@chat_bp.route('/streaming', methods=['POST'])
def streaming_chat_handle_route():
    # 1. Safely extract and validate the JSON payload
    payload = request.get_json(silent=True)

    if payload is None or 'message' not in payload:
        return {"status": "error", "message": "Missing 'message' in JSON body"}, 400

    user_message = payload.get('message')
    def generate():
        try:
            llm = DeepSeekService().get_writer_streaming_model()

            for chunk in llm.stream(user_message):
                response_data = json.dumps({"content": chunk.content})
                yield f"data: {response_data}\n\n"
            yield "data: [DONE]\n\n"

        except Exception as e:
            error_msg = json.dumps({"error": "Stream interrupted", "details": str(e)})
            yield f"data: {error_msg}\n\n"
            yield "data: [DONE]\n\n"

    return Response(
        generate(),
        mimetype='text/event-stream'
    )