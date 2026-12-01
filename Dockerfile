FROM python:3.13-slim
WORKDIR /app
COPY web_server.py index.html airway-review.html LICENSE NOTICE.md /app/
COPY src/ /app/src/
COPY assets/airway/aeropath-04.obj.gz assets/airway/aeropath-04.json.gz /app/assets/airway/
ENV PORT=10000
EXPOSE 10000
CMD ["python3", "web_server.py"]

