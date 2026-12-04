# Use Node.js base image
FROM node:20.19.0-alpine

# Declare build-time argument
ARG APP_WORKDIR=/app

# Use that argument to set working directory
WORKDIR ${APP_WORKDIR}

# Copy package files and install
COPY package*.json ./
RUN npm install

# Copy everything else
COPY . .

# Expose your dev port (adjust if using CRA)
EXPOSE 4200

# Start dev server
CMD ["npm", "run", "dev"]