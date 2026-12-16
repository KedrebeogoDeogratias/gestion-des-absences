import datetime
from zoneinfo import ZoneInfo


APPLICATION_TIMEZONE = ZoneInfo("Europe/Paris")


def today_in_application_timezone() -> datetime.date:
    """Return today's calendar date for the application, independent of host TZ."""
    return datetime.datetime.now(APPLICATION_TIMEZONE).date()
