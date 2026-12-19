FROM python:3.12-slim-bookworm@sha256:77ef0923e54ba27cd858ab39addb22d0e6cddb22165b8618429c9065dbf3fe68 AS lab
WORKDIR /lab
COPY requirements.lock .
RUN pip install --no-cache-dir --disable-pip-version-check -r requirements.lock && pip check
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ENTRYPOINT ["python"]

FROM lab AS analysis
COPY backend/requirements.lock backend/requirements.lock
RUN pip install --no-cache-dir --disable-pip-version-check -r backend/requirements.lock && pip check
RUN mkdir /coord /history && chmod 1777 /coord /history
