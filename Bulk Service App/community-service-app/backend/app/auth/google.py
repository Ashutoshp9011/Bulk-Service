from google.oauth2 import id_token
from google.auth.transport import requests
from app.config import settings
from fastapi import HTTPException

def verify_google_token(token: str):
    try:
        # Specify the CLIENT_ID of the app that accesses the backend:
        idinfo = id_token.verify_oauth2_token(
            token, 
            requests.Request(), 
            # We don't specify a single client ID here because we have multiple (web, android, ios)
            # Instead we verify the audience manually
        )

        if idinfo['aud'] not in settings.google_allowed_client_ids_list:
            raise ValueError('Could not verify audience.')

        # If multiple apps access this backend, we should also verify the issuer
        if idinfo['iss'] not in ['accounts.google.com', 'https://accounts.google.com']:
            raise ValueError('Wrong issuer.')

        return idinfo
    except ValueError as e:
        raise HTTPException(status_code=401, detail=f"Invalid Google token: {str(e)}")
