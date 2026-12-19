FROM python:3.12-slim-bookworm@sha256:77ef0923e54ba27cd858ab39addb22d0e6cddb22165b8618429c9065dbf3fe68
WORKDIR /lab
COPY requirements.lock .
RUN pip install --no-cache-dir --disable-pip-version-check -r requirements.lock && pip check
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ENTRYPOINT ["python"]
