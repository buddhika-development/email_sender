def _availability(value):
    checking_value = str(value).lower()

    if checking_value is None:
        return True
    return False