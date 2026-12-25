// Replica MySQL Database
const mysql = require("mysql2/promise");
require("dotenv").config();

const replicaPool = mysql.createPool({
    host: process.env.REPLICA_DB_HOST,
    user: process.env.REPLICA_DB_USER,
    password: process.env.REPLICA_DB_PASSWORD,
    database: process.env.REPLICA_DB_NAME,
    port: Number(process.env.REPLICA_DB_PORT) || 3307,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = replicaPool;