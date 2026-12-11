const express = require("express");
const app = express();

const cors = require("cors");
const bodyParser = require("body-parser");
const dotenv  = require("dotenv");

const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });


dotenv.config();


const allowedOrigins = [
   // 'http://localhost:4200',
   'http://10.121.51.184:4200', // 👈 ใส่ IP เครื่อง Server notebook
 // 'http://10.121.1.85'// เครื่อง server จริง

];


app.use(cors({
   origin: allowedOrigins,
   credentials: true
}));



app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));


//add new for socket
const http = require('http');
const server = http.createServer(app);

const { Server } = require('socket.io');
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});



// เก็บ io ไว้ใน global ให้ controller เรียกใช้ได้
global.io = io;

// ลอง log ดู
io.on('connection', (socket) => {
    console.log('client connected:', socket.id);
  
    socket.on('disconnect', () => {
      console.log('client disconnected:', socket.id);
    });
});
// ==== จบส่วน socket.io ====





const userController = require('./controllers/UserController')
const groupController = require('./controllers/GroupController')
const sectionController = require('./controllers/SectionController')
const partMasterController = require('./controllers/PartMasterController')
const locationController = require('./controllers/LocationController')
const controlLotController = require('./controllers/ControlLotController')
const issueController = require('./controllers/IssueController')
const transactionAllController = require('./controllers/transactionAllController') 


// user
app.post('/api/user/create', (req, res) => userController.create(req,res))
app.post('/api/user/list', (req, res) => userController.list(req,res))
app.post('/api/user/signIn', (req, res) => userController.signIn(req,res))
app.post('/api/user/signInRfId', (req, res) => userController.signInRfId(req,res))
app.get('/api/user/getStatusUser', (req, res) => userController.getStatusUser(req,res))


// group
app.post('/api/group/add', (req,res) => groupController.add(req,res))
app.get('/api/group/list',(req,res) => groupController.list(req,res))

// section
app.post('/api/section/add', (req,res) => sectionController.add(req,res))
app.get('/api/section/list',(req,res) => sectionController.list(req,res))


//partMaster
app.post('/api/partMaster/add', (req,res) => partMasterController.add(req,res))
app.get('/api/partMaster/list',(req,res) => partMasterController.list(req,res))
app.get('/api/partMaster/syncMasterPbass', (req,res) => partMasterController.syncMasterPbass(req,res))
app.post('/api/partMaster/updateMaster', (req,res) => partMasterController.updateMaster(req,res))
app.post('/api/partMaster/delete', (req,res) => partMasterController.delete(req,res))
app.post('/api/partMaster/mapSpecialCodePartModel', (req,res) => partMasterController.mapSpecialCodePartModel(req,res))
app.get('/api/partMaster/getMapSpecialCodePartModel', (req,res) => partMasterController.getMapSpecialCodePartModel(req,res))
app.post('/api/partMaster/editMapSpecialCodePartModel', (req,res) => partMasterController.editMapSpecialCodePartModel(req,res))
app.post('/api/partMaster/deleteMapSpecialCodePartModel', (req,res) => partMasterController.deleteMapSpecialCodePartModel(req,res))




//Location
app.post('/api/location/addRack', (req,res) => locationController.addRack(req,res))
app.post('/api/location/addArea', (req,res) => locationController.addArea(req,res))
app.post('/api/location/mapAreaRack',(req,res) => locationController.mapAreaRack(req,res))
app.get('/api/location/list',(req,res) => locationController.list(req,res))
app.get('/api/location/mapLocationPallet',(req,res) => locationController.mapLocationPallet(req,res))
app.get('/api/location/mapLocationPalletBox',(req,res) => locationController.mapLocationPalletBox(req,res))

app.post('/api/location/movePallet',(req,res) => locationController.movePallet(req,res))


//controlLot
app.post('/api/controlLot/add', (req,res) => controlLotController.add(req,res))
app.get('/api/controlLot/list',(req,res) => controlLotController.list(req,res))


//issue 
app.post('/api/issue/createPalletTemp', (req,res) => issueController.createPalletTemp(req,res))
app.post('/api/issue/fetchPalletTemp', (req,res) => issueController.fetchPalletTemp(req,res))
app.post('/api/issue/editPalletTemp', (req,res) => issueController.editPalletTemp(req,res))

app.post('/api/issue/fetchHeaderTemp', (req,res) => issueController.fetchHeaderTemp(req,res))
app.post('/api/issue/createHeaderTemp', (req,res) => issueController.createHeaderTemp(req,res))
app.post('/api/issue/addNormalQty', (req,res) => issueController.addNormalQty(req,res))

app.post('/api/issue/editHeaderTemp', (req,res) => issueController.editHeaderTemp(req,res))
app.post('/api/issue/createBoxTemp', (req,res) => issueController.createBoxTemp(req,res))
app.post('/api/issue/fetchBoxTempByHeadId', (req,res) => issueController.fetchBoxTempByHeadId(req,res))
app.post('/api/issue/editBoxIssueTemp', (req,res) => issueController.editBoxIssueTemp(req,res))

app.post('/api/issue/createHeaderTempFraction', (req,res) => issueController.createHeaderTempFraction(req,res))
app.post('/api/issue/mapFractionTemp', (req,res) => issueController.mapFractionTemp(req,res))
app.post('/api/issue/fractionTempListByHeaderTempId', (req, res) => issueController.fractionTempListByHeaderTempId(req, res));
app.post('/api/issue/editFractionTemp', (req, res) => issueController.editFractionTemp(req, res));
app.post('/api/issue/editFractionBoxTemp', (req, res) => issueController.editFractionBoxTemp(req, res));
app.post('/api/issue/deleteBoxTempIssue', (req, res) => issueController.deleteBoxTempIssue(req, res));
app.post('/api/issue/deleteAllBoxTempIssue', (req, res) => issueController.deleteAllBoxTempIssue(req, res));
app.post('/api/issue/deleteheaderTemp', (req, res) => issueController.deleteheaderTemp(req, res));
app.post('/api/issue/deleteheaderFractionTemp', (req, res) => issueController.deleteheaderFractionTemp(req, res));
app.post('/api/issue/deleteAllFractionBoxTemp', (req, res) => issueController.deleteAllFractionBoxTemp(req, res));
app.post('/api/issue/deleteFractionBoxTemp', (req, res) => issueController.deleteFractionBoxTemp(req, res));
app.post('/api/issue/printFullLabel', (req, res) => issueController.printFullLabel(req, res));
app.post('/api/issue/printPalletLabel', (req, res) => issueController.printPalletLabel(req, res));
app.post('/api/issue/printLabelInPallet',(req, res) => issueController.printLabelInPallet(req,res));
app.post('/api/issue/deletePalletTemp',(req, res) => issueController.deletePalletTemp(req,res));
app.post('/api/issue/savePallet',(req, res) => issueController.savePallet(req,res));
app.get('/api/issue/listPallet',(req, res) => issueController.listPallet(req,res));
app.post('/api/issue/listPalletById',(req, res) => issueController.listPalletById(req,res));

app.post('/api/issue/deleteHeaderBoxInPallet',(req, res) => issueController.deleteHeaderBoxInPallet(req,res));  
app.post('/api/issue/addHeaderInPallet',(req, res) => issueController.addHeaderInPallet(req,res));
app.post('/api/issue/addBoxInpallet',(req, res) => issueController.addBoxInpallet(req,res));
app.post('/api/issue/mapFractionTac',(req, res) => issueController.mapFractionTac(req,res));
app.post('/api/issue/fetchHeaderTempTac',(req, res) => issueController.fetchHeaderTempTac(req,res));
app.post('/api/issue/fetchBoxTac',(req, res) => issueController.fetchBoxTac(req,res));
app.post('/api/issue/fetchBoxFractionTac',(req, res) => issueController.fetchBoxFractionTac(req,res));
app.post('/api/issue/deleteByBoxTacId',(req, res) => issueController.deleteByBoxTacId(req,res));
app.post('/api/issue/deleteAllBoxTac',(req, res) => issueController.deleteAllBoxTac(req,res));
app.post('/api/issue/deleteAllBoxFractionTacId',(req, res) => issueController.deleteAllBoxFractionTacId(req,res));
app.post('/api/issue/editQtyBoxTac',(req, res) => issueController.editQtyBoxTac(req,res));
app.post('/api/issue/deleteHeaderTac',(req, res) => issueController.deleteHeaderTac(req,res));

app.post('/api/issue/deleteboxfractionTac',(req, res) => issueController.deleteboxfractionTac(req,res));
app.post('/api/issue/editHeaderTac',(req, res) => issueController.editHeaderTac(req,res));

app.post('/api/issue/saveNewHeaderTac',(req, res) => issueController.saveNewHeaderTac(req,res));
//app.post('/api/issue/deletePallet',(req, res) => issueController.deletePallet(req,res));
app.post('/api/issue/deletePallet',(req, res) => issueController.closedPallet(req,res));
app.post('/api/issue/closedPallet',(req, res) => issueController.closedPallet(req,res));


//transactionAll

app.get('/api/transactionAll/list',(req,res) => transactionAllController.list(req,res))



// เครื่อง server จริง
// server.listen(3011,() => {
//    console.log('API + WebSocket listening on port 3011');
//  });


server.listen(3001,'0.0.0.0', () => {
   console.log('API + WebSocket listening on port 3001');
});


