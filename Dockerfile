FROM node:20-bullseye-slim

RUN apt-get update && apt-get install -y \
    default-mysql-client \
    curl \
    unzip \
    libunwind8 \
    libicu-dev \
    gnupg2 \
    lsb-release \
    openssh-client \
    && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg \
    && curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /etc/apt/trusted.gpg.d/microsoft.gpg \
    && echo "deb http://apt.postgresql.org/pub/repos/apt/ $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
    && echo "deb [signed-by=/etc/apt/trusted.gpg.d/microsoft.gpg] https://packages.microsoft.com/debian/11/prod bullseye main" > /etc/apt/sources.list.d/mssql-release.list \
    && apt-get update && ACCEPT_EULA=Y apt-get install -y \
        postgresql-client-13 \
        postgresql-client-14 \
        postgresql-client-15 \
        postgresql-client-16 \
        mssql-tools \
        unixodbc-dev \
    && rm -rf /var/lib/apt/lists/*

# Install sqlpackage for MSSQL
RUN mkdir -p /opt/sqlpackage && \
    curl -L -o sqlpackage.zip https://aka.ms/sqlpackage-linux && \
    unzip sqlpackage.zip -d /opt/sqlpackage && \
    chmod a+x /opt/sqlpackage/sqlpackage && \
    rm sqlpackage.zip
ENV PATH="$PATH:/opt/sqlpackage"

# Install MongoDB Tools
RUN curl -L -o mongo-tools.tgz https://fastdl.mongodb.org/tools/db/mongodb-database-tools-debian11-x86_64-100.9.4.tgz && \
    tar -zxvf mongo-tools.tgz && \
    mv mongodb-database-tools-debian11-x86_64-100.9.4/bin/* /usr/local/bin/ && \
    rm -rf mongo-tools.tgz mongodb-database-tools-debian11-x86_64-100.9.4

WORKDIR /app

# Copy dependency files
COPY package.json package-lock.json ./

# Install dependencies
RUN npm install

# Copy the rest of the application
COPY . .

# Build Next.js application
RUN npm run build

# Expose port 3000
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
