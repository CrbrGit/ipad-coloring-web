FROM alpine:3.23
RUN apk add --no-cache py3-pillow libheif-tools nodejs
COPY prepare.py treat.mjs treatment.js package.json /app/
USER 1000:1000
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
STOPSIGNAL SIGINT
ENTRYPOINT ["python3", "-I", "/app/prepare.py"]
CMD ["/input", "/output"]
