
const primaryPool = require("../config/primaryDB");
const replicaPool = require("../config/secondaryDB");
const { redisClient } = require("../config/redis");

// ========================================
// GET PLANS - READ FROM REDIS / REPLICA
// ========================================

async function getPlans(req, res) {
    try {
        const bypassCache = req.query.cache === "false";
        let plans;
        let source;

        // 1. Check Redis Cache
        if (redisClient.isReady && !bypassCache) {
            try {
                const cachedPlans = await redisClient.get("billflow:plans");

                if (cachedPlans) {
                    console.log("Plans Cache HIT");

                    plans = JSON.parse(cachedPlans);

                    return res.status(200).json({
                        success: true,
                        count: plans.length,
                        data: plans,
                        source: "redis-cache"
                    });
                }
            } catch (cacheError) {
                console.log("Redis read failed:", cacheError.message);
            }
        }

        // 2. Cache MISS - Read from Replica
        console.log("Plans Cache MISS");

        try {
            const [rows] = await replicaPool.execute(
                `SELECT id, name, price, billing_cycle
                 FROM plans
                 ORDER BY id ASC`
            );

            plans = rows;
            source = "mysql-replica";

            console.log("Plans fetched from Replica DB");

        } catch (replicaError) {

            // 3. Replica Failed - Fallback to Primary
            console.log("Replica failed:", replicaError.message);
            console.log("Reading from Primary DB...");

            const [rows] = await primaryPool.execute(
                `SELECT id, name, price, billing_cycle
                 FROM plans
                 ORDER BY id ASC`
            );

            plans = rows;
            source = "mysql-primary-fallback";
        }

        // 4. Store result in Redis Cache
        if (redisClient.isReady && !bypassCache) {
            try {
                await redisClient.set(
                    "billflow:plans",
                    JSON.stringify(plans),
                    { EX: 60 }
                );

                console.log("Plans stored in Redis Cache");

            } catch (cacheError) {
                console.log("Redis write failed:", cacheError.message);
            }
        }

        // 5. Send Response
        return res.status(200).json({
            success: true,
            count: plans.length,
            data: plans,
            source: source
        });

    } catch (error) {
        console.error("Get plans error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch plans"
        });
    }
}


// ========================================
// CREATE PLAN - WRITE TO PRIMARY
// ========================================

async function createPlan(req, res) {
    try {
        const { name, price, billing_cycle } = req.body;

        // Validation
        if (!name || price == null || !billing_cycle) {
            return res.status(400).json({
                success: false,
                message: "Name, price and billing_cycle are required"
            });
        }

        if (!Number.isFinite(Number(price)) || Number(price) < 0) {
            return res.status(400).json({
                success: false,
                message: "Price must be a valid non-negative number"
            });
        }

        // INSERT into Primary DB
        const [result] = await primaryPool.execute(
            `INSERT INTO plans (name, price, billing_cycle)
             VALUES (?, ?, ?)`,
            [name, Number(price), billing_cycle]
        );

        console.log("Plan created in Primary DB");

        // Invalidate Redis Cache
        if (redisClient.isReady) {
            try {
                await redisClient.del("billflow:plans");
                console.log("Plans cache invalidated");
            } catch (cacheError) {
                console.log("Redis invalidation failed:", cacheError.message);
            }
        }

        return res.status(201).json({
            success: true,
            message: "Plan created successfully",
            data: {
                id: result.insertId,
                name,
                price: Number(price),
                billing_cycle
            }
        });

    } catch (error) {
        console.error("Create plan error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to create plan"
        });
    }
}


// ========================================
// UPDATE PLAN - WRITE TO PRIMARY
// ========================================

async function updatePlan(req, res) {
    try {
        const { id } = req.params;
        const { name, price, billing_cycle } = req.body;

        // Validation
        if (!name || price == null || !billing_cycle) {
            return res.status(400).json({
                success: false,
                message: "Name, price and billing_cycle are required"
            });
        }

        if (!Number.isFinite(Number(price)) || Number(price) < 0) {
            return res.status(400).json({
                success: false,
                message: "Price must be a valid non-negative number"
            });
        }

        // UPDATE Primary DB
        const [result] = await primaryPool.execute(
            `UPDATE plans
             SET name = ?, price = ?, billing_cycle = ?
             WHERE id = ?`,
            [name, Number(price), billing_cycle, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Plan not found"
            });
        }

        console.log("Plan updated in Primary DB");

        // Invalidate Redis Cache
        if (redisClient.isReady) {
            try {
                await redisClient.del("billflow:plans");
                console.log("Plans cache invalidated after update");
            } catch (cacheError) {
                console.log("Redis invalidation failed:", cacheError.message);
            }
        }

        return res.status(200).json({
            success: true,
            message: "Plan updated successfully",
            data: {
                id: Number(id),
                name,
                price: Number(price),
                billing_cycle
            }
        });

    } catch (error) {
        console.error("Update plan error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update plan"
        });
    }
}


// ========================================
// EXPORT CONTROLLERS
// ========================================

module.exports = {
    getPlans,
    createPlan,
    updatePlan
};
