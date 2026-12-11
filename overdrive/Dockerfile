FROM node:24-alpine
WORKDIR /app
COPY overdrive/package*.json ./overdrive/
RUN npm ci --prefix overdrive --omit=dev
COPY overdrive/server/ ./overdrive/server/
COPY public/volta-rapida/championship-points.js public/volta-rapida/course-settings.js public/volta-rapida/car-models.js public/volta-rapida/car-paint.js public/volta-rapida/basalt-course.js public/volta-rapida/gp-course.js public/volta-rapida/helix-course.js public/volta-rapida/destination-courses.js public/volta-rapida/circuit.js public/volta-rapida/park.js public/volta-rapida/vehicle.js public/volta-rapida/race.js public/volta-rapida/solo-modes.js ./public/volta-rapida/
ENV PORT=8787 OVERDRIVE_HOST=0.0.0.0
RUN mkdir -p /app/overdrive/data && chown node:node /app/overdrive/data
VOLUME /app/overdrive/data
EXPOSE 8787
USER node
CMD ["node","overdrive/server/run.mjs"]
