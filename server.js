const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');   // 🔥 FIXED: replaced bcrypt with bcryptjs
const mongoose = require('mongoose');
const cors = require('cors');

const port = 3000 || 3001;

// MongoDB Connection
mongoose.connect('mongodb+srv://sanjaymjs789:sanjay123@mern12.kxsuvxv.mongodb.net/parking')
  .then(() => console.log("Connected to MongoDB"))
  .catch(err => console.log("MongoDB error:", err));

// User Schema
const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true }
});

const User = mongoose.model('User', UserSchema);

// Parking Schema
const ParkingSchema = new mongoose.Schema({
    vehicleNo: { type: String, required: true },
    slotNo: { type: Number, required: true },
    entryTime: { type: Date, default: Date.now },
    exitTime: { type: Date, default: null },
    fee: { type: Number, default: 0 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

const Parking = mongoose.model('Parking', ParkingSchema);

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.urlencoded({ extended: true }));

// JWT Middleware
const verifyToken = (req, res, next) => {
    const authHeader = req.header('authorization');

    if (!authHeader)
        return res.status(403).send('A token is required for authentication');

    const parts = authHeader.split(' ');

    if (parts.length !== 2 || parts[0] !== 'Bearer')
        return res.status(401).send('Invalid authorization header format');

    const token = parts[1];

    jwt.verify(token, 'R7x$9KpQmA2Z!Ew8D#JtL@5sH^NfB4', (err, decoded) => {
        if (err) return res.status(401).send('Invalid token');

        req.userId = decoded.userId;
        next();
    });
};

// Register User
app.post('/api/register', async (req, res) => {
    try {
        const { username, password } = req.body;

        const hashedPassword = await bcrypt.hash(password, 10); // bcryptjs hashing

        const user = new User({ username, password: hashedPassword });
        await user.save();

        res.status(200).send("User registered");
    } catch (err) {
        res.status(500).send("Error registering user");
    }
});

// Login User
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        const user = await User.findOne({ username });
        if (!user)
            return res.status(400).send('Invalid credentials');

        const isValid = await bcrypt.compare(password, user.password); // bcryptjs compare
        if (!isValid)
            return res.status(400).send("Invalid credentials");

        const token = jwt.sign(
            { userId: user._id },
            'R7x$9KpQmA2Z!Ew8D#JtL@5sH^NfB4'
        );

        res.json({ token, userId: user._id });
    } catch (err) {
        res.status(500).send('Error logging in');
    }
});

// Create Parking Entry
app.post('/api/parking', verifyToken, async (req, res) => {
    try {
        const { vehicleNo, slotNo } = req.body;

        const existing = await Parking.findOne({ slotNo, exitTime: null });
        if (existing)
            return res.status(400).send("Slot already occupied");

        const parking = new Parking({
            vehicleNo,
            slotNo,
            user: req.userId
        });

        await parking.save();
        res.status(201).send('Parking entry added');
    } catch (err) {
        res.status(500).send("Error adding parking entry");
    }
});

// Get Parking Entries
app.get('/api/parkings', verifyToken, async (req, res) => {
    try {
        const items = await Parking.find({ user: req.userId });
        res.status(200).send(items);
    } catch (err) {
        res.status(500).send("Error fetching parking entries");
    }
});

// Update Parking Entry
app.put('/api/parking/update', verifyToken, async (req, res) => {
    const { vehicleNo, slotNo, id } = req.body;

    try {
        const parking = await Parking.findOne({ _id: id, user: req.userId });
        if (!parking)
            return res.status(404).send("Parking entry not found");

        if (slotNo !== parking.slotNo) {
            const occupied = await Parking.findOne({ slotNo, exitTime: null });
            if (occupied)
                return res.status(400).send("Slot already occupied");
        }

        await Parking.findByIdAndUpdate(id, { vehicleNo, slotNo });
        res.status(200).send("Parking entry updated successfully");
    } catch (err) {
        res.status(500).send("Error updating parking entry");
    }
});

// Exit Parking
app.put('/api/parking/exit/:id', verifyToken, async (req, res) => {
    const id = req.params.id;

    try {
        const parking = await Parking.findOne({ _id: id, user: req.userId });
        if (!parking)
            return res.status(404).send("Parking entry not found");

        if (parking.exitTime)
            return res.status(400).send("Vehicle already exited");

        const exitTime = new Date();
        const durationMs = exitTime - parking.entryTime;
        const minutes = Math.ceil(durationMs / (1000 * 60));
        const fee = minutes * 10;

        await Parking.findByIdAndUpdate(id, { exitTime, fee });

        res.status(200).send({ message: "Vehicle exited successfully", fee });
    } catch (err) {
        res.status(500).send("Error exiting parking");
    }
});

// Delete Parking Entry
app.delete('/api/parking/delete/:id', verifyToken, async (req, res) => {
    const id = req.params.id;
    try {
        const parking = await Parking.findOne({ _id: id, user: req.userId });
        if (!parking)
            return res.status(404).send("Parking entry not found");

        await Parking.findByIdAndDelete(id);
        res.status(200).send("Parking entry deleted successfully");
    } catch (err) {
        res.status(500).send("Error deleting parking entry");
    }
});

// Start server
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
