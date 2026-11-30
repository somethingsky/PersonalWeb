FROM python:3.12-slim
ARG VCS_REF=unknown
LABEL org.opencontainers.image.revision=$VCS_REF
WORKDIR /app
COPY app ./app
COPY public ./public
COPY experiment-scen ./experiment-scen
RUN test -f public/portal/index.html && \
    test -f public/vendor/three/three.module.min.js && \
    test -f experiment-scen/confession-web/assets/js/app.js && \
    test -f experiment-scen/christmas/index.html && \
    useradd --create-home --uid 10001 app && mkdir /data && chown app:app /data
USER app
ENV DATA_DIR=/data AI_CONFIG=/run/secrets/ai-config.json PORT=8080 PYTHONDONTWRITEBYTECODE=1
EXPOSE 8080
CMD ["python", "-u", "app/main.py"]
