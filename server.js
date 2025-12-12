const express = require('express')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcrypt')
const mongoose = require('mongoose')
const cors = require('cors')

const port = 3000 || 3001

mongoose.connect('mongodb+srv://sanjaymjs789:sanjay123@mern12.kxsuvxv.mongodb.net/parking').then(()=> console.log("connected to mongodb")).catch(err => console.log("MongoDB error:",err))

const UserSchema = new mongoose.Schema({
    username: {type : String, required : true, unique : true},
    password : {type : String, required : true}
})

const User = mongoose.model('User', UserSchema)

const app = express()
app.use(express.json())
app.use(cors())
app.use(express.urlencoded({ extended: true }));

const ParkingSchema = new mongoose.Schema({
    vehicleNo: {type: String, required: true},
    slotNo: {type: Number, required: true},
    entryTime: {type: Date, default: Date.now},
    exitTime: {type: Date, default: null},
    fee: {type: Number, default: 0},
    user: {type: mongoose.Schema.Types.ObjectId, ref: 'User'}
})

const Parking = mongoose.model('Parking', ParkingSchema)

//middleware to verify jwt
const verifyToken = (req, res, next) => {
    const authHeader = req.header('authorization');   // e.g. "Bearer <token>"
    console.log('AUTH HEADER:', authHeader);
    if (!authHeader) {
        return res.status(403).send('A token is required for authentication');
    }
    const parts = authHeader.split(' ');  // ["Bearer", "<token>"]
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
        return res.status(401).send('Invalid authorization header format');
    }
    const token = parts[1];  // this is the clean token without spaces
    console.log('TOKEN TO VERIFY:', token);
    jwt.verify(token, 'R7x$9KpQmA2Z!Ew8D#JtL@5sH^NfB4', (err, decoded) => {
        if (err) {
            console.error('JWT VERIFY ERROR:', err.message);
            return res.status(401).send('invalid token');
        }
        req.userId = decoded.userId;
        next();
    });
};

app.post('/api/register',async (req,res)=>{
    try{
        const {username, password} = req.body
        const hashedPassword = await bcrypt.hash(password,10)
        const user = new User({username, password: hashedPassword})
        await user.save()
        res.status(200).send("user registered")
    }catch(err){
        res.status(500).send("Error registering user")
    }
})

app.post('/api/login',async(req,res)=>{
    try{
        const {username,password} = req.body
        const user = await User.findOne({username})
        if(!user){
            return res.status(400).send('Invalid credentials')
        }
        const ispasswordvalid = await bcrypt.compare(password,user.password)
        if(!ispasswordvalid){
            return res.status(400).send("Invalid credentials")
        }
        const token = jwt.sign({userId: user._id}, 'R7x$9KpQmA2Z!Ew8D#JtL@5sH^NfB4')
        res.json({token, userId:user._id})
    }catch(err){
        res.status(500).send('Error logging in')
    }
})

// Create parking entry
app.post('/api/parking',verifyToken,async(req,res)=>{
    try{
        const {vehicleNo, slotNo} = req.body
        
        // Check if slot is already occupied
        const existingParking = await Parking.findOne({slotNo, exitTime: null})
        if(existingParking){
            return res.status(400).send("Slot already occupied")
        }

        const parking = new Parking({vehicleNo, slotNo, user: req.userId})
        await parking.save()
        res.status(201).send('Parking entry added')
    }catch(err){
        res.status(500).send("Error adding parking entry")
    }
})

// Get all parking entries
app.get('/api/parkings', verifyToken, async(req,res)=>{
    try{
        const parkingItems = await Parking.find({user: req.userId})
        res.status(200).send(parkingItems)
    }catch(err){
        res.status(500).send("Error fetching parking entries")
    }
})

// Update parking entry
app.put('/api/parking/update',verifyToken,async(req,res)=>{
    const {vehicleNo, slotNo, id} = req.body
    try{
        const parking = await Parking.findOne({_id: id, user: req.userId})
        if(!parking){
            return res.status(404).send("Parking entry not found")
        }
        
        // Check if new slot is occupied
        if(slotNo !== parking.slotNo){
            const slotOccupied = await Parking.findOne({slotNo, exitTime: null})
            if(slotOccupied){
                return res.status(400).send("Slot already occupied")
            }
        }

        await Parking.findByIdAndUpdate(id,{vehicleNo, slotNo},{new:true})
        res.status(200).send("Parking entry updated successfully")
    }catch(err){
        res.status(500).send("Error updating the parking entry")
    }
})

// Exit parking (update exit time and calculate fee)
app.put('/api/parking/exit/:id',verifyToken,async(req,res)=>{
    const id = req.params.id
    try{
        const parking = await Parking.findOne({_id: id, user: req.userId})
        if(!parking){
            return res.status(404).send("Parking entry not found")
        }
        if(parking.exitTime){
            return res.status(400).send("Vehicle already exited")
        }

        const exitTime = new Date()
        const durationMs = exitTime - parking.entryTime
        const minutes = Math.ceil(durationMs / (1000 * 60))
        const fee = minutes * 10 // ₹10 per minute

        await Parking.findByIdAndUpdate(id,{exitTime, fee},{new:true})
        res.status(200).send({message: "Vehicle exited successfully", fee})
    }catch(err){
        res.status(500).send("Error exiting parking")
    }
})

// Delete parking entry
app.delete('/api/parking/delete/:id',verifyToken,async(req,res)=>{
    const id = req.params.id
    console.log(id)
    try{
        const parking = await Parking.findOne({_id: id, user: req.userId})
        if(!parking){
            return res.status(404).send("Parking entry not found")
        }
        await Parking.findByIdAndDelete(id)
        res.status(200).send("Parking entry deleted successfully")
    }catch(err){
        res.status(500).send(err)
    }
})

app.listen(port,()=>{
    console.log(`server is running on port ${port}`);
})
