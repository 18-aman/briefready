"""Shared fixtures. Pin "today" so date-based tests keep passing after the sample dates pass."""

from datetime import date

import pytest

import rule_engine

FIXED_TODAY = date(2026, 12, 1)


@pytest.fixture(autouse=True)
def _pin_today(monkeypatch):
    monkeypatch.setattr(rule_engine, "_today", lambda: FIXED_TODAY)
    yield


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    import main

    main._request_log.clear()
    yield
    main._request_log.clear()
