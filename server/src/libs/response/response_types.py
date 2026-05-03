from flask import jsonify

def SUCCESS(message: str, data: list[dict]):
    return jsonify({
        'message': message,
        'data': data,
        'status': 'success'
    }),200

def ERROR(message: str, data: list[dict]):
    return jsonify({
        'message': message,
        'status': 'Something went wrong.'
    }),500

def NOT_FOUND(message: str, data: list[dict]):
    return jsonify({
        'message': message,
        'status': 'Not Found'
    }),404