const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const QRCode = require("qrcode");
const bwipjs = require("bwip-js");
const { edit } = require("./GroupController");

module.exports = {
  createPalletTemp: async (req, res) => {
    try {
      const { userId, date, shift, mapAreaRackId, labelType } = req.body;

      if (
        userId == null ||
        date == null ||
        mapAreaRackId == null ||
        !shift ||
        !labelType
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const newDatePallet = new Date(date);
      if (isNaN(newDatePallet.getTime())) {
        return res.status(400).send({ message: "invalid_dateIssue" });
      }

      const createPalletTemp = await prisma.palletTemp.create({
        data: {
          date: newDatePallet,
          shift: shift,
          mapAreaRackId: parseInt(mapAreaRackId),
          labelType: labelType,
          userId: parseInt(userId),
        },
      });

      return res.send({
        message: "create_Pallet_temp_success",
        data: createPalletTemp,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  editPalletTemp: async (req, res) => {
    try {
      const { palletTempId, date, shift, mapAreaRackId, labelType } = req.body;

      if (
        palletTempId == null ||
        date == null ||
        mapAreaRackId == null ||
        !shift ||
        !labelType
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const newDatePallet = new Date(date);
      if (isNaN(newDatePallet.getTime())) {
        return res.status(400).send({ message: "invalid_dateIssue" });
      }

      const updatePalletTemp = await prisma.palletTemp.update({
        where: {
          id: parseInt(palletTempId),
        },
        data: {
          date: date,
          shift: shift,
          mapAreaRackId: parseInt(mapAreaRackId),
          labelType: labelType,
        },
      });

      return res.send({
        message: "edit_pallet_temp_success",
        data: updatePalletTemp,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  deletePalletTemp: async (req, res) => {
    try {
      const { palletTempId } = req.body;

      // =====================================================
      // VALIDATE
      // =====================================================

      if (palletTempId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const palletTempIdInt = parseInt(palletTempId);

      if (Number.isNaN(palletTempIdInt)) {
        return res.status(400).send({
          message: "invalid_palletTempId",
        });
      }

      // =====================================================
      // CHECK PALLET
      // =====================================================

      const checkPallet = await prisma.palletTemp.findFirst({
        where: {
          id: palletTempIdInt,

          status: "use",
        },
      });

      if (!checkPallet) {
        return res.status(404).send({
          message: "pallet_temp_not_found",
        });
      }

      // =====================================================
      // DELETE TRANSACTION
      // =====================================================

      const result = await prisma.$transaction(async (tx) => {
        // =================================================
        // 1) FIND HEADER ทั้งหมดของ PALLET นี้
        // =================================================

        const headers = await tx.headerIssueTemp.findMany({
          where: {
            palletTempId: palletTempIdInt,
          },

          select: {
            id: true,
          },
        });

        // เอาไว้ Summary หลัง Delete

        let deletedMapCount = 0;

        let deletedFractionHeaderCount = 0;

        let deletedBoxCount = 0;

        let deletedHeaderCount = 0;

        // =================================================
        // 2) LOOP HEADER ทีละตัว
        // =================================================

        for (const header of headers) {
          const headerTempIdInt = Number(header.id);

          // ===============================================
          // 2.1 DELETE MAP FRACTION ก่อน
          // ===============================================

          const deletedMap = await tx.mapHeaderIssueTempFraction.deleteMany({
            where: {
              headerId: headerTempIdInt,
            },
          });

          deletedMapCount += deletedMap.count;

          // ===============================================
          // 2.2 DELETE HEADER FRACTION
          // ===============================================

          const deletedFractionHeader =
            await tx.headerIssueTempFraction.deleteMany({
              where: {
                headerId: headerTempIdInt,
              },
            });

          deletedFractionHeaderCount += deletedFractionHeader.count;

          // ===============================================
          // 2.3 DELETE BOX TEMP
          // ===============================================

          const deletedBox = await tx.boxIssueTemp.deleteMany({
            where: {
              headerId: headerTempIdInt,
            },
          });

          deletedBoxCount += deletedBox.count;

          // ===============================================
          // 2.4 DELETE HEADER TEMP
          // ===============================================

          const deletedHeader = await tx.headerIssueTemp.deleteMany({
            where: {
              id: headerTempIdInt,

              palletTempId: palletTempIdInt,
            },
          });

          deletedHeaderCount += deletedHeader.count;
        }

        // =================================================
        // 3) DELETE PALLET TEMP
        // หลัง Header ทั้งหมดถูกลบแล้ว
        // =================================================

        const deletedPallet = await tx.palletTemp.delete({
          where: {
            id: palletTempIdInt,
          },
        });

        // =================================================
        // RESULT
        // =================================================

        return {
          palletTempId: palletTempIdInt,

          foundHeaderCount: headers.length,

          deletedMapHeaderIssueTempFractionCount: deletedMapCount,

          deletedHeaderIssueTempFractionCount: deletedFractionHeaderCount,

          deletedBoxIssueTempCount: deletedBoxCount,

          deletedHeaderIssueTempCount: deletedHeaderCount,

          deletedPalletTemp: deletedPallet,
        };
      });

      // =====================================================
      // SUCCESS
      // =====================================================

      return res.send({
        message: "delete_pallet_temp_success",

        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  fetchPalletTemp: async (req, res) => {
    try {
      const { userId } = req.body;

      const palletTemp = await prisma.palletTemp.findFirst({
        where: {
          status: "use",
          userId: parseInt(userId),
        },
        orderBy: { id: "desc" },
      });

      return res.send({ results: palletTemp });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  createHeaderTemp: async (req, res) => {
    try {
      const {
        itemNo,
        itemName,
        groupId,
        controlLot,
        totalBox,
        moveMentThreeMonth,
        normalQty,
        palletTempId,
        userId,
        specialCode
      } = req.body;

      if (
        userId == null ||
        groupId == null ||
        totalBox == null ||
        normalQty == null ||
        palletTempId == null ||
        !itemNo ||
        !itemName ||
        !moveMentThreeMonth 
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const headerIssueTemp = await prisma.headerIssueTemp.create({
        data: {
          palletTempId: parseInt(palletTempId),
          itemNo: itemNo,
          itemName: itemName,
          groupId: parseInt(groupId),
          controlLot: controlLot,
          normalQty: parseInt(normalQty),
          totalBox: parseInt(totalBox),
          moveMentThreeMonth: moveMentThreeMonth,
          userId: parseInt(userId),
          specialCode: String(specialCode || "")
        },
      });

      return res.send({
        message: "add_issue_header_temp_success",
        data: headerIssueTemp,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  fetchHeaderTemp: async (req, res) => {
    try {
      const { userId } = req.body;

      if (userId == null) {
        return res.status(400).send({
          message: "missing_userId",
        });
      }

      const userIdInt = parseInt(userId);

      if (Number.isNaN(userIdInt)) {
        return res.status(400).send({
          message: "invalid_userId",
        });
      }

      // ===============================
      // Header ทั้งหมดของ User
      // ===============================

      const headers = await prisma.headerIssueTemp.findMany({
        where: {
          status: "use",
          userId: userIdInt,
        },

        orderBy: {
          id: "desc",
        },
      });

      // ===============================
      // เพิ่มข้อมูล Box ของแต่ละ Header
      // ===============================

      const results = await Promise.all(
        headers.map(async (header) => {
          // ---------------------------
          // Header Fraction ล่าสุด
          // ---------------------------

          const fractionHeader = await prisma.headerIssueTempFraction.findFirst(
            {
              where: {
                headerId: header.id,
                status: "use",
              },

              orderBy: {
                id: "desc",
              },

              select: {
                id: true,
                qtyBox: true,
              },
            }
          );

          // ---------------------------
          // Box ที่ถูก Map เป็น Fraction
          // ---------------------------

          const fractionMaps = await prisma.mapHeaderIssueTempFraction.findMany(
            {
              where: {
                headerId: header.id,
                status: "use",
              },

              select: {
                boxId: true,
              },
            }
          );

          const fractionBoxIds = fractionMaps
            .map((x) => x.boxId)
            .filter((id) => id != null);

          // ---------------------------
          // Box เต็มที่ Scan แล้ว
          // เอาเฉพาะ Box ที่ไม่ได้อยู่ Fraction
          // ---------------------------

          const normalScannedQty = await prisma.boxIssueTemp.count({
            where: {
              headerId: header.id,
              status: "use",

              id:
                fractionBoxIds.length > 0
                  ? {
                      notIn: fractionBoxIds,
                    }
                  : undefined,
            },
          });

          // ---------------------------
          // Box เศษที่ Scan แล้ว
          // ---------------------------

          const fractionScannedQty = fractionMaps.length;

          return {
            ...header,

            fractionQty: Number(fractionHeader?.qtyBox || 0),

            normalScannedQty: Number(normalScannedQty),

            fractionScannedQty: Number(fractionScannedQty),
          };
        })
      );

      return res.send({
        results: results,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  editHeaderTemp: async (req, res) => {
    try {
      const {
        headerTempId,
        userId,
        itemNo,
        itemName,
        groupId,
        controlLot,
        totalBox,
        moveMentThreeMonth,
        normalQty,
        palletTempId,
        specialCode
      } = req.body;

      if (
        userId == null ||
        groupId == null ||
        totalBox == null ||
        headerTempId == null ||
        normalQty == null ||
        palletTempId == null ||
        !itemNo ||
        !itemName ||
        !moveMentThreeMonth 
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      // update headTemp issue

      const headerIssueTemp = await prisma.headerIssueTemp.update({
        where: {
          id: parseInt(headerTempId),
          palletTempId: parseInt(palletTempId),
          userId: parseInt(userId),
        },
        data: {
          itemNo: itemNo,
          itemName: itemName,
          groupId: parseInt(groupId),
          controlLot: String(controlLot || "").trim(),
          normalQty: parseInt(normalQty),
          totalBox: parseInt(totalBox),
          moveMentThreeMonth: moveMentThreeMonth,
          specialCode: String(specialCode || "")
        },
      });

      return res.send({
        message: "edit_issue_header_temp_success",
        data: headerIssueTemp,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  createBoxTemp: async (req, res) => {
    try {
      const { headTempId, itemNo, itemName, wosNo, dwg, dieNo, lotNo, qty } =
        req.body;

      if (
        headTempId == null ||
        !itemNo ||
        !itemName ||
        !wosNo ||
        !dwg ||
        !dieNo ||
        !lotNo ||
        qty == null
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const checkBoxByItemMaster = await prisma.partMaster.findFirst({
        where: {
          itemNo: itemNo,
          status: "use",
        },
      });

      if (!checkBoxByItemMaster) {
        return res
          .status(400)
          .send({ message: "ไม่มี ItemNo และ ItemName นี้ในระบบ" });
      }

      //check in table box before scan receive temp
      const latestBoxIssue = await prisma.box.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },

        orderBy: {
          id: "desc",
        },
      });

      if (latestBoxIssue) {
        const checkLatestBoxClosed = await prisma.headerBoxClosed.findFirst({
          where: {
            boxId: latestBoxIssue.id,

            status: "use",
          },
        });

        if (!checkLatestBoxClosed) {
          return res.status(400).send({
            message: "WOS No นี้ยังอยู่ในระบบ",
          });
        }
      }

      const checkBoxRepeat = await prisma.boxIssueTemp.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxRepeat) {
        return res.status(400).send({ message: "WOS No นี้ถูก Scan ไปแล้ว" });
      }

      const checkBoxTacRepeat = await prisma.boxTAC.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxTacRepeat) {
        return res
          .status(400)
          .send({ message: "WOS No นี้ถูก Scan ไปแล้วใน Pallet เดิม" });
      }

      const boxIssueTemp = await prisma.boxIssueTemp.create({
        data: {
          headerId: parseInt(headTempId),
          itemNo: itemNo,
          itemName: itemName,
          wosNo: wosNo,
          dwg: dwg,
          dieNo: dieNo,
          lotNo: lotNo,
          qty: parseInt(qty),
        },
      });

      return res.send({
        message: "add_box_issue_temp_success",
        data: boxIssueTemp,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  fetchBoxTempByHeadId: async (req, res) => {
    try {
      const { headerId } = req.body;

      if (headerId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headerIdInt = parseInt(headerId);

      if (Number.isNaN(headerIdInt)) {
        return res.status(400).send({
          message: "invalid_headerId",
        });
      }

      const rows = await prisma.boxIssueTemp.findMany({
        where: {
          status: "use",
          headerId: headerIdInt,

          // ไม่เอา Box ที่ถูก map เป็น Box เศษแล้ว
          MapHeaderIssueTempFraction: {
            none: {
              headerId: headerIdInt,
              status: "use",
            },
          },
        },
        orderBy: {
          id: "asc",
        },
        select: {
          id: true,
          headerId: true,
          itemNo: true,
          itemName: true,
          wosNo: true,
          dwg: true,
          dieNo: true,
          lotNo: true,
          qty: true,
        },
      });

      return res.send({
        results: rows,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  editBoxIssueTemp: async (req, res) => {
    try {
      const { headTempId, boxTempId, qty } = req.body;

      if (headTempId == null || boxTempId == null || qty == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headTempIdInt = parseInt(headTempId);
      const boxTempIdInt = parseInt(boxTempId);
      const qtyInt = parseInt(qty);

      if (
        Number.isNaN(headTempIdInt) ||
        Number.isNaN(boxTempIdInt) ||
        Number.isNaN(qtyInt)
      ) {
        return res.status(400).send({
          message: "invalid_number_fields",
        });
      }

      if (qtyInt <= 0) {
        return res.status(400).send({
          message: "invalid_qty",
        });
      }

      const checkBoxIssueTemp = await prisma.boxIssueTemp.findFirst({
        where: {
          id: boxTempIdInt,
          headerId: headTempIdInt,
          status: "use",
        },
      });

      if (!checkBoxIssueTemp) {
        return res.status(400).send({
          message: "box_issueTemp_notFound",
        });
      }

      const update = await prisma.boxIssueTemp.update({
        where: {
          id: boxTempIdInt,
        },
        data: {
          qty: qtyInt,
        },
      });

      return res.send({
        message: "update_BoxTemp_success",
        data: update,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  createHeaderTempFraction: async (req, res) => {
    try {
      const { headTempId, qtyBox } = req.body;

      if (headTempId == null || qtyBox == null) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const checkHeaderIssueTemp = await prisma.headerIssueTemp.findFirst({
        where: {
          id: parseInt(headTempId),
          status: "use",
        },
      });

      if (!checkHeaderIssueTemp) {
        return res.status(400).send({ message: "header_issueTemp_notFound" });
      }

      const headerIssueTempFraction =
        await prisma.headerIssueTempFraction.create({
          data: {
            headerId: parseInt(headTempId),
            qtyBox: parseInt(qtyBox),
          },
        });

      return res.send({
        message: "create_headerTempFraction_success",
        data: headerIssueTempFraction,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  mapFractionTemp: async (req, res) => {
    try {
      const {
        headTempId,
        headFractionId,
        itemNo,
        itemName,
        wosNo,
        dwg,
        dieNo,
        lotNo,
        qty,
      } = req.body;

      if (
        headTempId == null ||
        headFractionId == null ||
        !itemNo ||
        !itemName ||
        !wosNo ||
        !dwg ||
        !dieNo ||
        !lotNo ||
        qty == null
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const checkHeaderIssueTemp = await prisma.headerIssueTemp.findFirst({
        where: {
          id: parseInt(headTempId),
          status: "use",
        },
      });

      if (!checkHeaderIssueTemp) {
        return res.status(400).send({ message: "header_issueTemp_notFound" });
      }

      const headerIssueTempFraction =
        await prisma.headerIssueTempFraction.findFirst({
          where: {
            id: parseInt(headFractionId),
            status: "use",
          },
        });

      if (!headerIssueTempFraction) {
        return res
          .status(400)
          .send({ message: "header_issueTemp_fraction_notFound" });
      }

      const checkBoxByItemMaster = await prisma.partMaster.findFirst({
        where: {
          itemNo: itemNo,
          status: "use",
        },
      });

      if (!checkBoxByItemMaster) {
        return res
          .status(400)
          .send({ message: "ไม่มี ItemNo และ ItemName นี้ในระบบ" });
      }

      //check in table box before scan receive temp
      const latestBoxIssue = await prisma.box.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },

        orderBy: {
          id: "desc",
        },
      });

      if (latestBoxIssue) {
        const checkLatestBoxClosed = await prisma.headerBoxClosed.findFirst({
          where: {
            boxId: latestBoxIssue.id,

            status: "use",
          },
        });

        if (!checkLatestBoxClosed) {
          return res.status(400).send({
            message: "WOS No นี้ยังอยู่ในระบบ",
          });
        }
      }

      const checkBoxRepeat = await prisma.boxIssueTemp.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxRepeat) {
        return res.status(400).send({ message: "WOS No นี้ถูก Scan ไปแล้ว" });
      }

      const checkBoxTacRepeat = await prisma.boxTAC.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxTacRepeat) {
        return res
          .status(400)
          .send({ message: "WOS No นี้ถูก Scan ไปแล้วใน Pallet เดิม" });
      }

      const result = await prisma.$transaction(async (tx) => {
        const boxIssueTemp = await tx.boxIssueTemp.create({
          data: {
            headerId: parseInt(headTempId),
            itemNo: itemNo,
            itemName: itemName,
            wosNo: wosNo,
            dwg: dwg,
            dieNo: dieNo,
            lotNo: lotNo,
            qty: parseInt(qty),
          },
        });

        const mapHeaderIssueTempFraction =
          await tx.mapHeaderIssueTempFraction.create({
            data: {
              headerId: parseInt(headTempId),
              headerFractionId: parseInt(headFractionId),
              boxId: parseInt(boxIssueTemp.id),
            },
          });

        return {
          boxIssueTemp,
          mapHeaderIssueTempFraction,
        };
      });

      return res.send({
        message: "map_fractionTemp_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  fractionTempListByHeaderTempId: async (req, res) => {
    try {
      const { headTempId } = req.body;

      if (headTempId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headTempIdInt = parseInt(headTempId);

      if (Number.isNaN(headTempIdInt)) {
        return res.status(400).send({
          message: "invalid_headTempId",
        });
      }

      // 1) check ว่า HeaderIssueTemp หลักมีจริงไหม
      const checkHeaderIssueTemp = await prisma.headerIssueTemp.findFirst({
        where: {
          id: headTempIdInt,
          status: "use",
        },
      });

      if (!checkHeaderIssueTemp) {
        return res.status(400).send({
          message: "header_issueTemp_notFound",
        });
      }

      // 2) หา HeaderIssueTempFraction จาก headerId ของ HeaderIssueTemp
      const headerFraction = await prisma.headerIssueTempFraction.findFirst({
        where: {
          headerId: headTempIdInt,
          status: "use",
        },
        orderBy: {
          id: "desc",
        },
        select: {
          id: true,
          headerId: true,
          qtyBox: true,
          timeStmp: true,
          status: true,
        },
      });

      // ถ้ายังไม่มี Header เศษ ให้ return ว่าง
      if (!headerFraction) {
        return res.send({
          message: "fraction_temp_list_success",
          headerFraction: null,
          results: [],
        });
      }

      // 3) เอา id ของ HeaderIssueTempFraction ไปหา map ว่ามี boxId อะไรบ้าง
      const maps = await prisma.mapHeaderIssueTempFraction.findMany({
        where: {
          headerId: headTempIdInt,
          headerFractionId: headerFraction.id,
          status: "use",
        },
        orderBy: {
          id: "asc",
        },
        select: {
          id: true,
          headerId: true,
          headerFractionId: true,
          boxId: true,
          timeStmp: true,
        },
      });

      const boxIds = maps.map((m) => m.boxId);

      // ถ้ามี Header เศษแล้ว แต่ยังไม่มี Box ที่ map อยู่
      if (boxIds.length === 0) {
        return res.send({
          message: "fraction_temp_list_success",
          headerFraction,
          results: [],
        });
      }

      // 4) เอา boxId ไปดึงข้อมูล BoxIssueTemp
      const boxes = await prisma.boxIssueTemp.findMany({
        where: {
          id: {
            in: boxIds,
          },
          status: "use",
        },
        select: {
          id: true,
          headerId: true,
          itemNo: true,
          itemName: true,
          wosNo: true,
          dwg: true,
          dieNo: true,
          lotNo: true,
          qty: true,
          timeStmp: true,
          status: true,
        },
      });

      // 5) รวมข้อมูล map + box เพื่อให้ frontend ใช้งานง่าย
      const rows = maps
        .map((m) => {
          const box = boxes.find((b) => b.id === m.boxId);

          if (!box) return null;

          return {
            mapId: m.id,
            headerFractionId: m.headerFractionId,
            boxId: m.boxId,

            id: box.id,
            headerId: box.headerId,
            itemNo: box.itemNo,
            itemName: box.itemName,
            wosNo: box.wosNo,
            dwg: box.dwg,
            dieNo: box.dieNo,
            lotNo: box.lotNo,
            qty: box.qty,
            timeStmp: box.timeStmp,
            status: box.status,
          };
        })
        .filter((row) => row !== null);

      return res.send({
        message: "fraction_temp_list_success",
        headerFraction,
        results: rows,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  editFractionTemp: async (req, res) => {
    try {
      const { headFractionTempId, headTempId, qtyBox } = req.body;

      if (headFractionTempId == null || headTempId == null || qtyBox == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headFractionTempIdInt = parseInt(headFractionTempId);
      const headTempIdInt = parseInt(headTempId);
      const qtyBoxInt = parseInt(qtyBox);

      if (
        Number.isNaN(headFractionTempIdInt) ||
        Number.isNaN(headTempIdInt) ||
        Number.isNaN(qtyBoxInt)
      ) {
        return res.status(400).send({
          message: "invalid_number_fields",
        });
      }

      if (qtyBoxInt <= 0) {
        return res.status(400).send({
          message: "invalid_qtyBox",
        });
      }

      const checkHeaderFractionTemp =
        await prisma.headerIssueTempFraction.findFirst({
          where: {
            id: headFractionTempIdInt,
            headerId: headTempIdInt,
            status: "use",
          },
        });

      if (!checkHeaderFractionTemp) {
        return res.status(400).send({
          message: "header_issueTemp_fraction_notFound",
        });
      }

      const scannedCount = await prisma.mapHeaderIssueTempFraction.count({
        where: {
          headerId: headTempIdInt,
          headerFractionId: headFractionTempIdInt,
          status: "use",
        },
      });

      if (qtyBoxInt < scannedCount) {
        return res.status(400).send({
          message: "qtyBox_less_than_scanned_box",
        });
      }

      const update = await prisma.headerIssueTempFraction.update({
        where: {
          id: headFractionTempIdInt,
        },
        data: {
          qtyBox: qtyBoxInt,
        },
      });

      return res.send({
        message: "update_headerFractionTemp_success",
        data: update,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  editFractionBoxTemp: async (req, res) => {
    try {
      const { headFractionTempId, headTempId, boxTempId, qty } = req.body;

      if (
        headFractionTempId == null ||
        headTempId == null ||
        boxTempId == null ||
        qty == null
      ) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headFractionTempIdInt = parseInt(headFractionTempId);
      const headTempIdInt = parseInt(headTempId);
      const boxTempIdInt = parseInt(boxTempId);
      const qtyInt = parseInt(qty);

      if (
        Number.isNaN(headFractionTempIdInt) ||
        Number.isNaN(headTempIdInt) ||
        Number.isNaN(boxTempIdInt) ||
        Number.isNaN(qtyInt)
      ) {
        return res.status(400).send({
          message: "invalid_number_fields",
        });
      }

      if (qtyInt <= 0) {
        return res.status(400).send({
          message: "invalid_qty",
        });
      }

      const checkMapHeaderFractionTemp =
        await prisma.mapHeaderIssueTempFraction.findFirst({
          where: {
            headerId: headTempIdInt,
            headerFractionId: headFractionTempIdInt,
            boxId: boxTempIdInt,
            status: "use",
          },
        });

      if (!checkMapHeaderFractionTemp) {
        return res.status(400).send({
          message: "map_header_issueFractionTemp_notFound",
        });
      }

      const checkBoxIssueTemp = await prisma.boxIssueTemp.findFirst({
        where: {
          id: boxTempIdInt,
          headerId: headTempIdInt,
          status: "use",
        },
      });

      if (!checkBoxIssueTemp) {
        return res.status(400).send({
          message: "box_issueTemp_notFound",
        });
      }

      const update = await prisma.boxIssueTemp.update({
        where: {
          id: boxTempIdInt,
        },
        data: {
          qty: qtyInt,
        },
      });

      return res.send({
        message: "update_fractionBoxTemp_success",
        data: update,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteBoxTempIssue: async (req, res) => {
    try {
      const { boxTempId } = req.body;

      if (boxTempId == null) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const current = await prisma.boxIssueTemp.findFirst({
        where: { id: parseInt(boxTempId), status: "use" },
        select: { id: true },
      });

      if (!current) {
        return res.status(404).send({ message: "boxTemp_not_found" });
      }

      const deleted = await prisma.boxIssueTemp.delete({
        where: {
          id: parseInt(boxTempId),
        },
      });

      return res.send({ message: "delete_box_temp_success", data: deleted });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteAllBoxTempIssue: async (req, res) => {
    try {
      const { headerTempId } = req.body;

      if (headerTempId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headerTempIdInt = parseInt(headerTempId);

      if (Number.isNaN(headerTempIdInt)) {
        return res.status(400).send({
          message: "invalid_headerTempId",
        });
      }

      const currentHeader = await prisma.headerIssueTemp.findFirst({
        where: {
          id: headerTempIdInt,
          status: "use",
        },
        select: {
          id: true,
        },
      });

      if (!currentHeader) {
        return res.status(404).send({
          message: "headerIssueTemp_not_found",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1) หา boxId ที่ถูกใช้เป็น Box เศษแล้ว
        const mappedFractionBoxes =
          await tx.mapHeaderIssueTempFraction.findMany({
            where: {
              headerId: headerTempIdInt,
              status: "use",
            },
            select: {
              boxId: true,
            },
          });

        const mappedBoxIds = mappedFractionBoxes
          .map((x) => x.boxId)
          .filter((id) => id != null);

        // 2) ลบเฉพาะ BoxIssueTemp ที่ไม่อยู่ใน MapHeaderIssueTempFraction
        const deletedBoxIssueTemp = await tx.boxIssueTemp.deleteMany({
          where: {
            headerId: headerTempIdInt,
            status: "use",

            id:
              mappedBoxIds.length > 0
                ? {
                    notIn: mappedBoxIds,
                  }
                : undefined,
          },
        });

        return {
          headerTempId: headerTempIdInt,
          mappedBoxIds,
          skippedFractionBoxCount: mappedBoxIds.length,
          deletedBoxIssueTempCount: deletedBoxIssueTemp.count,
        };
      });

      return res.send({
        message: "delete_all_box_temp_issue_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteheaderTemp: async (req, res) => {
    try {
      const { headerTempId } = req.body;

      if (headerTempId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headerTempIdInt = parseInt(headerTempId);

      if (Number.isNaN(headerTempIdInt)) {
        return res.status(400).send({
          message: "invalid_headerTempId",
        });
      }

      const current = await prisma.headerIssueTemp.findFirst({
        where: {
          id: headerTempIdInt,
          status: "use",
        },
        select: {
          id: true,
        },
      });

      if (!current) {
        return res.status(404).send({
          message: "headerIssueTemp_not_found",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1) ลบ MapHeaderIssueTempFraction ก่อน
        // เพราะ map อ้างถึง HeaderIssueTemp, HeaderIssueTempFraction, BoxIssueTemp
        const deletedMapHeaderIssueTempFraction =
          await tx.mapHeaderIssueTempFraction.deleteMany({
            where: {
              headerId: headerTempIdInt,
            },
          });

        // 2) ลบ HeaderIssueTempFraction
        const deletedHeaderIssueTempFraction =
          await tx.headerIssueTempFraction.deleteMany({
            where: {
              headerId: headerTempIdInt,
            },
          });

        // 3) ลบ BoxIssueTemp ทั้งหมดของ Header นี้
        const deletedBoxIssueTemp = await tx.boxIssueTemp.deleteMany({
          where: {
            headerId: headerTempIdInt,
          },
        });

        // 4) ลบ HeaderIssueTemp ตัวหลัก
        const deletedHeaderIssueTemp = await tx.headerIssueTemp.delete({
          where: {
            id: headerTempIdInt,
          },
        });

        return {
          deletedMapHeaderIssueTempFractionCount:
            deletedMapHeaderIssueTempFraction.count,

          deletedHeaderIssueTempFractionCount:
            deletedHeaderIssueTempFraction.count,

          deletedBoxIssueTempCount: deletedBoxIssueTemp.count,

          deletedHeaderIssueTemp,
        };
      });

      return res.send({
        message: "delete_header_temp_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteheaderFractionTemp: async (req, res) => {
    try {
      const { headerFractionTempId } = req.body;

      if (headerFractionTempId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headerFractionTempIdInt = parseInt(headerFractionTempId);

      if (Number.isNaN(headerFractionTempIdInt)) {
        return res.status(400).send({
          message: "invalid_headerFractionTempId",
        });
      }

      const current = await prisma.headerIssueTempFraction.findFirst({
        where: {
          id: headerFractionTempIdInt,
          status: "use",
        },
        select: {
          id: true,
          headerId: true,
          qtyBox: true,
        },
      });

      if (!current) {
        return res.status(404).send({
          message: "headerIssueTempFraction_not_found",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1) หา boxId จาก MapHeaderIssueTempFraction ก่อน
        const maps = await tx.mapHeaderIssueTempFraction.findMany({
          where: {
            headerFractionId: headerFractionTempIdInt,
          },
          select: {
            id: true,
            boxId: true,
          },
        });

        const boxIds = maps.map((m) => m.boxId).filter((id) => id != null);

        // 2) ลบ MapHeaderIssueTempFraction ก่อน
        // เพราะ map มี FK ไปหา BoxIssueTemp และ HeaderIssueTempFraction
        const deletedMapHeaderIssueTempFraction =
          await tx.mapHeaderIssueTempFraction.deleteMany({
            where: {
              headerFractionId: headerFractionTempIdInt,
            },
          });

        // 3) ลบ BoxIssueTemp ที่ถูก map กับ Header Fraction นี้
        const deletedBoxIssueTemp =
          boxIds.length > 0
            ? await tx.boxIssueTemp.deleteMany({
                where: {
                  id: {
                    in: boxIds,
                  },
                },
              })
            : { count: 0 };

        // 4) ลบ HeaderIssueTempFraction
        const deletedHeaderIssueTempFraction =
          await tx.headerIssueTempFraction.delete({
            where: {
              id: headerFractionTempIdInt,
            },
          });

        return {
          headerFractionTempId: headerFractionTempIdInt,
          headerTempId: current.headerId,

          deletedMapHeaderIssueTempFractionCount:
            deletedMapHeaderIssueTempFraction.count,

          deletedBoxIssueTempCount: deletedBoxIssueTemp.count,

          deletedHeaderIssueTempFraction,
        };
      });

      return res.send({
        message: "delete_header_fraction_temp_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteAllFractionBoxTemp: async (req, res) => {
    try {
      const { headerFractionId } = req.body;

      if (headerFractionId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headerFractionIdInt = parseInt(headerFractionId);

      if (Number.isNaN(headerFractionIdInt)) {
        return res.status(400).send({
          message: "invalid_headerFractionId",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1) หา boxId ทั้งหมดที่อยู่ใน headerFractionId นี้ก่อน
        const maps = await tx.mapHeaderIssueTempFraction.findMany({
          where: {
            headerFractionId: headerFractionIdInt,
          },
          select: {
            id: true,
            boxId: true,
          },
        });

        const boxIds = maps.map((m) => m.boxId).filter((id) => id != null);

        // 2) ลบ MapHeaderIssueTempFraction ก่อน
        // เพราะ table นี้อ้างอิง BoxIssueTemp อยู่
        const deletedMapHeaderIssueTempFraction =
          await tx.mapHeaderIssueTempFraction.deleteMany({
            where: {
              headerFractionId: headerFractionIdInt,
            },
          });

        // 3) ลบ BoxIssueTemp ตาม boxId ที่เก็บไว้
        const deletedBoxIssueTemp =
          boxIds.length > 0
            ? await tx.boxIssueTemp.deleteMany({
                where: {
                  id: {
                    in: boxIds,
                  },
                },
              })
            : { count: 0 };

        return {
          headerFractionId: headerFractionIdInt,
          boxIds,

          deletedMapHeaderIssueTempFractionCount:
            deletedMapHeaderIssueTempFraction.count,

          deletedBoxIssueTempCount: deletedBoxIssueTemp.count,
        };
      });

      return res.send({
        message: "delete_all_fraction_box_temp_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteFractionBoxTemp: async (req, res) => {
    try {
      const { boxId } = req.body;

      if (boxId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const boxIdInt = parseInt(boxId);

      if (Number.isNaN(boxIdInt)) {
        return res.status(400).send({
          message: "invalid_boxId",
        });
      }

      const currentBox = await prisma.boxIssueTemp.findFirst({
        where: {
          id: boxIdInt,
          status: "use",
        },
        select: {
          id: true,
          headerId: true,
          itemNo: true,
          itemName: true,
          wosNo: true,
          lotNo: true,
          qty: true,
        },
      });

      if (!currentBox) {
        return res.status(404).send({
          message: "boxIssueTemp_not_found",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1) ลบ MapHeaderIssueTempFraction ก่อน
        const deletedMapHeaderIssueTempFraction =
          await tx.mapHeaderIssueTempFraction.deleteMany({
            where: {
              boxId: boxIdInt,
            },
          });

        // 2) ลบ BoxIssueTemp จริง
        const deletedBoxIssueTemp = await tx.boxIssueTemp.delete({
          where: {
            id: boxIdInt,
          },
        });

        return {
          boxId: boxIdInt,
          deletedMapHeaderIssueTempFractionCount:
            deletedMapHeaderIssueTempFraction.count,
          deletedBoxIssueTemp,
        };
      });

      return res.send({
        message: "delete_fraction_box_temp_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  printFullLabel: async (req, res) => {
    let browser;

    try {
      const { default: puppeteer } = await import("puppeteer");

      const { headerId, labelType } = req.body || {};

      if (headerId == null) {
        return res.status(400).send({
          message: "missing_headerId",
        });
      }

      const headerIdInt = parseInt(headerId);

      if (Number.isNaN(headerIdInt)) {
        return res.status(400).send({
          message: "invalid_headerId",
        });
      }

      /* =====================================================
       TEMP FIXED VALUE
    ===================================================== */

      const FIX_OQC_LOT_NO = "S67258";
      const FIX_ID_PALLET = "26801001";
      const FIX_ID_LABEL = "26801004";
      const FIX_LOCATION_DISPLAY = "H101";

      const FIX_LABEL_TYPE = (labelType || "FG").toString().trim() || "FG";

      /* =====================================================
       HELPERS
    ===================================================== */

      const escapeHtml = (value) => {
        return (value ?? "")
          .toString()
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");
      };

      const formatNumber = (value) => {
        const n = Number(value || 0);

        if (!Number.isFinite(n)) {
          return "0";
        }

        return n.toLocaleString("en-US");
      };

      const formatDateDMY = (value) => {
        if (!value) {
          return "";
        }

        const d = new Date(value);

        if (Number.isNaN(d.getTime())) {
          return "";
        }

        return (
          `${d.getDate()}/` + `${d.getMonth() + 1}/` + `${d.getFullYear()}`
        );
      };

      /* =====================================================
       SHORT LOT NO
    ===================================================== */

      const getShortLotNo = (lotNo) => {
        const raw = (lotNo || "").toString().trim();

        if (!raw) {
          return "";
        }

        if (raw.length >= 6) {
          return raw.slice(1, 6);
        }

        return raw;
      };

      /* =====================================================
       CHUNK ARRAY
    ===================================================== */

      const chunkArray = (arr, size) => {
        const result = [];

        for (let i = 0; i < arr.length; i += size) {
          result.push(arr.slice(i, i + size));
        }

        return result;
      };

      /* =====================================================
       QTY DISPLAY
    ===================================================== */

      const qtyMultiplyList = (qtyList = []) => {
        const qtyMap = new Map();

        qtyList.forEach((qty) => {
          const n = Number(qty || 0);

          qtyMap.set(n, (qtyMap.get(n) || 0) + 1);
        });

        return Array.from(qtyMap.entries()).map(([qty, count]) => ({
          qty,
          count,
          text: `${formatNumber(qty)} x ${count}`,
        }));
      };

      /* =====================================================
       IMAGE
    ===================================================== */

      const toPngDataUri = (buffer) => {
        return `data:image/png;base64,` + buffer.toString("base64");
      };

      /* =====================================================
       BARCODE
    ===================================================== */

      const generateBarcodeDataUrl = async (text, opts = {}) => {
        const png = await bwipjs.toBuffer({
          bcid: "code128",

          text: String(text || ""),

          scale: opts.scale || 2,

          height: opts.height || 18,

          includetext: false,

          textxalign: "center",

          backgroundcolor: "FFFFFF",
        });

        return toPngDataUri(png);
      };

      /* =====================================================
       QR CODE
    ===================================================== */

      const generateQrDataUrl = async (text, width = 150) => {
        return await QRCode.toDataURL(String(text ?? ""), {
          errorCorrectionLevel: "M",

          margin: 1,

          width: width,
        });
      };

      /* =====================================================
       FIX LENGTH
    ===================================================== */

      const padRight = (value, len) => {
        return String(value ?? "")
          .padEnd(len, " ")
          .slice(0, len);
      };

      const padLeft = (value, len) => {
        return String(value ?? "")
          .padStart(len, " ")
          .slice(-len);
      };

      /* =====================================================
       QR STOCK IN
    ===================================================== */

      const buildStockInQrText = ({ oqcLotNo, dieNo, lotNo, totalQty }) => {
        const oqcPart = padRight(oqcLotNo || "", 6);

        const scPart = padRight("", 1);

        const diePart = padRight(dieNo || "", 10);

        const lotPart = padRight(lotNo || "", 12);

        const qtyPart = padLeft(totalQty == null ? "" : String(totalQty), 13);

        return oqcPart + scPart + diePart + lotPart + qtyPart;
      };

      /* =====================================================
       QR ISSUE D/O
    ===================================================== */

      const buildIssueDoQrText = ({ lotNo, dieNo, oqcLotNo, idPallet }) => {
        const lotPart = padRight(lotNo || "", 8);

        const diePart = padRight(dieNo || "", 5);

        const boxQtyPart = padRight("", 3);

        const oqcPalletPart = padRight(
          `${oqcLotNo || ""}/${idPallet || ""}`,
          15
        );

        const remarkPart = padRight("", 15);

        return lotPart + diePart + boxQtyPart + oqcPalletPart + remarkPart;
      };

      /* =====================================================
       LOAD HEADER
    ===================================================== */

      const header = await prisma.headerIssueTemp.findFirst({
        where: {
          id: headerIdInt,

          status: "use",
        },

        include: {
          User: true,
        },
      });

      if (!header) {
        return res.status(400).send({
          message: "header_issueTemp_notFound",
        });
      }

      /* =====================================================
       LOCATION
    ===================================================== */

      const location = await prisma.location.findFirst({
        where: {
          id: header.locationId,

          status: "use",
        },
      });

      /* =====================================================
       NORMAL BOX
    ===================================================== */

      const normalRows = await prisma.boxIssueTemp.findMany({
        where: {
          headerId: headerIdInt,

          status: "use",

          MapHeaderIssueTempFraction: {
            none: {
              headerId: headerIdInt,

              status: "use",
            },
          },
        },

        orderBy: {
          id: "asc",
        },

        select: {
          id: true,

          headerId: true,

          itemNo: true,

          itemName: true,

          wosNo: true,

          dwg: true,

          dieNo: true,

          lotNo: true,

          qty: true,
        },
      });

      /* =====================================================
       FRACTION BOX
    ===================================================== */

      const fractionMaps = await prisma.mapHeaderIssueTempFraction.findMany({
        where: {
          headerId: headerIdInt,

          status: "use",
        },

        orderBy: {
          id: "asc",
        },

        include: {
          BoxIssueTemp: {
            select: {
              id: true,

              headerId: true,

              itemNo: true,

              itemName: true,

              wosNo: true,

              dwg: true,

              dieNo: true,

              lotNo: true,

              qty: true,

              status: true,
            },
          },
        },
      });

      const fractionRows = fractionMaps

        .filter((map) => {
          return map.BoxIssueTemp && map.BoxIssueTemp.status === "use";
        })

        .map((map) => {
          return {
            id: map.BoxIssueTemp.id,

            headerId: map.BoxIssueTemp.headerId,

            itemNo: map.BoxIssueTemp.itemNo,

            itemName: map.BoxIssueTemp.itemName,

            wosNo: map.BoxIssueTemp.wosNo,

            dwg: map.BoxIssueTemp.dwg,

            dieNo: map.BoxIssueTemp.dieNo,

            lotNo: map.BoxIssueTemp.lotNo,

            qty: map.BoxIssueTemp.qty,
          };
        });

      /* =====================================================
       FIRST ROW
    ===================================================== */

      const firstAnyRow = normalRows[0] || fractionRows[0] || null;

      /* =====================================================
       GROUP BY LOT
    ===================================================== */

      const groupMap = new Map();

      const addRowToGroup = (row, kind) => {
        const shortLotNo = getShortLotNo(row.lotNo || "");

        const key = shortLotNo || "-";

        if (!groupMap.has(key)) {
          groupMap.set(key, {
            lotNo: shortLotNo || "-",

            dwg: (row.dwg || "").toString().trim(),

            dieNo: (row.dieNo || "").toString().trim(),

            itemNo: (row.itemNo || "").toString().trim(),

            fullQtyList: [],

            partialQtyList: [],
          });
        }

        const target = groupMap.get(key);

        const qty = Number(row.qty || 0);

        if (kind === "FULL") {
          target.fullQtyList.push(qty);
        } else {
          target.partialQtyList.push(qty);
        }
      };

      normalRows.forEach((row) => {
        addRowToGroup(row, "FULL");
      });

      fractionRows.forEach((row) => {
        addRowToGroup(row, "PARTIAL");
      });

      /* =====================================================
       GROUP RESULT
    ===================================================== */

      let groupedRows = Array.from(groupMap.values()).map((group, index) => {
        const fullQtyItems = qtyMultiplyList(group.fullQtyList);

        const partialQtyItems = qtyMultiplyList(group.partialQtyList);

        const fullTotal = group.fullQtyList.reduce((sum, qty) => {
          return sum + Number(qty || 0);
        }, 0);

        const partialTotal = group.partialQtyList.reduce((sum, qty) => {
          return sum + Number(qty || 0);
        }, 0);

        return {
          no: index + 1,

          lotNo: group.lotNo,

          dwg: group.dwg,

          dieNo: group.dieNo,

          itemNo: group.itemNo,

          fullBoxText: fullQtyItems.map((item) => item.text),

          partialBoxText: partialQtyItems.map((item) => item.text),

          totalQty: fullTotal + partialTotal,
        };
      });

      /* =====================================================
       SORT
    ===================================================== */

      groupedRows = groupedRows.sort((a, b) => {
        return String(a.lotNo).localeCompare(String(b.lotNo), undefined, {
          numeric: true,

          sensitivity: "base",
        });
      });

      groupedRows = groupedRows.map((row, index) => {
        return {
          ...row,

          no: index + 1,
        };
      });

      /* =====================================================
       HEADER VALUES
    ===================================================== */

      const itemNoForBarcode = firstAnyRow?.itemNo || header.itemNo || "";

      const itemName = header.itemName || firstAnyRow?.itemName || "";

      const idPallet = FIX_ID_PALLET;

      const idLabel = FIX_ID_LABEL;

      const oqcLotNo = FIX_OQC_LOT_NO;

      const displayLocation = FIX_LOCATION_DISPLAY;

      /* =====================================================
       ITEM BARCODE
    ===================================================== */

      const topLeftBarcode = await generateBarcodeDataUrl(itemNoForBarcode, {
        scale: 3.0,

        height: 28,
      });

      /* =====================================================
       ID PALLET / LABEL QR
    ===================================================== */

      const idPalletLabelQrText = `${idPallet}\t${idLabel}`;

      const idPalletLabelQr = await generateQrDataUrl(idPalletLabelQrText, 140);

      /* =====================================================
       LOT QR
    ===================================================== */

      const groupedRowsWithQr = [];

      for (const row of groupedRows) {
        const stockInQrText = buildStockInQrText({
          oqcLotNo: oqcLotNo,

          dieNo: row.dieNo || "",

          lotNo: row.lotNo || "",

          totalQty: row.totalQty || 0,
        });

        const issueDoQrText = buildIssueDoQrText({
          lotNo: row.lotNo || "",

          dieNo: row.dieNo || "",

          oqcLotNo: oqcLotNo,

          idPallet: idPallet,
        });

        const stockInQr = await generateQrDataUrl(stockInQrText);

        const issueDoQr = await generateQrDataUrl(issueDoQrText);

        groupedRowsWithQr.push({
          ...row,

          stockInQrText,
          issueDoQrText,

          stockInQr,
          issueDoQr,
        });
      }

      /* =====================================================
       4 GROUP / PAGE
    ===================================================== */

      const rowsPerPage = 4;

      const pageGroups =
        groupedRowsWithQr.length > 0
          ? chunkArray(groupedRowsWithQr, rowsPerPage)
          : [[]];

      /* =====================================================
       GRAND TOTAL
    ===================================================== */

      const grandTotalQty = groupedRowsWithQr.reduce((sum, row) => {
        return sum + Number(row.totalQty || 0);
      }, 0);

      /* =====================================================
       QTY CELL
    ===================================================== */

      const renderQtyCell = (items) => {
        if (!items || !items.length) {
          return `
            <div class="cell-line">
              -
            </div>
          `;
        }

        return items
          .map((text) => {
            return `
                <div class="cell-line">
                  ${escapeHtml(text)}
                </div>
              `;
          })
          .join("");
      };

      /* =====================================================
       EMPTY ROW
    ===================================================== */

      const renderEmptyRow = () => {
        return `
          <tr class="empty-row">

            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>

          </tr>
        `;
      };

      /* =====================================================
       TABLE ROWS
    ===================================================== */

      const renderTableRows = (rows) => {
        const htmlRows = [];

        for (let i = 0; i < rowsPerPage; i++) {
          const row = rows[i];

          if (!row) {
            htmlRows.push(renderEmptyRow());

            continue;
          }

          htmlRows.push(`
            <tr class="data-row">

              <td class="row-no">
                ${escapeHtml(row.no)}
              </td>

              <td class="lot-cell">
                ${escapeHtml(row.lotNo)}
              </td>

              <td class="box-cell">
                ${renderQtyCell(row.fullBoxText)}
              </td>

              <td class="box-cell">
                ${renderQtyCell(row.partialBoxText)}
              </td>

              <td class="total-cell">
                ${escapeHtml(formatNumber(row.totalQty))}
              </td>

              <td class="qr-cell">
                <img
                  class="qr-img"
                  src="${row.stockInQr}"
                />
              </td>

              <td class="qr-cell">
                <img
                  class="qr-img"
                  src="${row.issueDoQr}"
                />
              </td>

            </tr>
          `);
        }

        return htmlRows.join("");
      };

      /* =====================================================
       RENDER PAGE
    ===================================================== */

      const renderPage = (rows) => {
        const dwgNo = firstAnyRow?.dwg || "";

        const dieNo = firstAnyRow?.dieNo || "";

        const employeeEmpNo = header?.User?.empNo || "";

        const employeeName = header?.User?.name || "";

        return `
          <section class="page">

            <div class="sheet">


              <!-- TOP HEADER -->

              <div class="top-header">


                <div class="barcode-wrap">

                  <img
                    class="top-barcode"
                    src="${topLeftBarcode}"
                  />

                </div>


                <div class="top-center">

                  <div class="item-no">

                    ${escapeHtml(itemNoForBarcode)}

                  </div>


                  <div class="item-name">

                    ${escapeHtml(itemName)}

                  </div>

                </div>


                <div class="top-type">

                  ${escapeHtml(FIX_LABEL_TYPE)}

                </div>


              </div>



              <!-- LOCATION / OQC -->

              <div class="highlight-row">


                <div class="highlight-location">

                  Loc. ${escapeHtml(displayLocation)}

                </div>


                <div class="highlight-oqc">

                  OQC Lot No.&nbsp;
                  ${escapeHtml(oqcLotNo)}

                </div>


                <div></div>


              </div>



              <!-- META + ID QR -->

              <div class="meta-grid">


                <div class="meta-left">


                  <div class="meta-row">

                    <span class="label">
                      Date :
                    </span>

                    <span class="value">

                      ${escapeHtml(formatDateDMY(header.dateIssue))}

                    </span>

                  </div>


                  <div class="meta-row employee-row">

                    <span class="label">
                      Employee. :
                    </span>

                    <span class="value employee-value">

                      <span>

                        ${escapeHtml(employeeEmpNo)}

                      </span>


                      <span>

                        ${escapeHtml(employeeName)}

                      </span>

                    </span>

                  </div>


                  <div class="meta-row remark-row">

                    <span class="label">
                      Remark
                    </span>

                    <span class="value">
                      &nbsp;
                    </span>

                  </div>


                </div>



                <div class="meta-center">


                  <div class="meta-row">

                    <span class="label">
                      Dwg.No.
                    </span>

                    <span class="value">

                      ${escapeHtml(dwgNo)}

                    </span>

                  </div>


                  <div class="meta-row">

                    <span class="label">
                      Die No.
                    </span>

                    <span class="value">

                      ${escapeHtml(dieNo)}

                    </span>

                  </div>


                  <div class="meta-row">

                    <span class="label">
                      Total Qty
                    </span>

                    <span class="value">

                      ${escapeHtml(formatNumber(grandTotalQty))}

                      <span class="pcs">
                        pcs
                      </span>

                    </span>

                  </div>


                </div>



                <div class="id-qr-block">


                  <img
                    class="id-qr-img"
                    src="${idPalletLabelQr}"
                  />


                  <div class="id-info">

                    <div>

                      ID Pallet :
                      ${escapeHtml(idPallet)}

                    </div>


                    <div>

                      ID Label :
                      ${escapeHtml(idLabel)}

                    </div>

                  </div>


                </div>


              </div>



              <!-- TABLE -->

              <div class="table-area">

                <table class="main-table">


                  <thead>

                    <tr>

                      <th class="col-no">
                        No.
                      </th>

                      <th class="col-lot">
                        Lot No.
                      </th>

                      <th class="col-box">
                        Full Box
                      </th>

                      <th class="col-box">
                        Partial Box
                      </th>

                      <th class="col-total">
                        Total Qty
                      </th>

                      <th class="col-qr">
                        Stock in
                      </th>

                      <th class="col-qr">
                        Issue D/O
                      </th>

                    </tr>

                  </thead>


                  <tbody>

                    ${renderTableRows(rows)}

                  </tbody>


                </table>

              </div>



              <!-- FOOTER -->

              <div class="bottom-bar">


                <div class="bottom-left">

                  Normal movement within 3 month.

                  &nbsp;&nbsp;&nbsp;

                  If over, move within :

                  <b>

                    ${escapeHtml(header.moveMentThreeMonth || "-")}

                  </b>

                </div>


                <div class="bottom-right">

                  QA-02-001-A0646 Rev. C

                </div>


              </div>


            </div>

          </section>
        `;
      };

      /* =====================================================
       ALL PAGE
    ===================================================== */

      const pagesHtml = pageGroups.map((rows) => renderPage(rows)).join("");

      /* =====================================================
       HTML
    ===================================================== */

      const html = `
      <!DOCTYPE html>

      <html>

      <head>

        <meta charset="UTF-8" />


        <style>


          @page {

            size:
              A4 landscape;

            margin:
              5mm;

          }



          * {

            box-sizing:
              border-box;

          }



          html,
          body {

            margin:
              0;

            padding:
              0;

            width:
              100%;

            font-family:
              Arial,
              "TH Sarabun New",
              sans-serif;

            color:
              #111;

          }



          body {

            font-size:
              14px;

          }



          /* ==========================================
             PAGE
          =========================================== */

          .page {

            width:
              100%;

            height:
              200mm;

            break-after:
              page;

            page-break-after:
              always;

          }



          .page:last-child {

            break-after:
              auto;

            page-break-after:
              auto;

          }



          .sheet {

            width:
              100%;

            height:
              200mm;

            border:
              2px solid #222;

            padding:
              8px 10px 8px;

            display:
              flex;

            flex-direction:
              column;

            position:
              relative;

          }



          /* ==========================================
             TOP HEADER
          =========================================== */

          .top-header {

            display:
              grid;

            grid-template-columns:
              300px
              minmax(0, 1fr)
              78px;

            column-gap:
              24px;

            align-items:
              start;

            min-height:
              106px;

            margin-bottom:
              3px;

          }



          .barcode-wrap {

            padding-top:
              5px;

          }



          .top-barcode {

            display:
              block;

            width:
              285px;

            height:
              72px;

            object-fit:
              fill;

          }



          .top-center {

            padding-top:
              1px;

            min-width:
              0;

          }



          .item-no {

            color:
              #111;

            font-size:
              48px;

            line-height:
              1;

            font-weight:
              900;

            letter-spacing:
              0.2px;

            white-space:
              nowrap;

            margin-bottom:
              13px;

          }



          .item-name {

            color:
              #111;

            font-size:
              41px;

            line-height:
              1.02;

            font-weight:
              900;

            white-space:
              nowrap;

          }



          .top-type {

            color:
              #111;

            text-align:
              right;

            font-size:
              36px;

            line-height:
              1;

            font-weight:
              900;

            padding-top:
              9px;

          }



          /* ==========================================
             LOCATION + OQC
          =========================================== */

          .highlight-row {

            display:
              grid;

            grid-template-columns:
              300px
              minmax(0, 1fr)
              78px;

            column-gap:
              24px;

            align-items:
              center;

            min-height:
              51px;

            margin-top:
              0;

            /*
              เดิม 7px
              รอบนี้เพิ่มระยะด้านล่าง
            */
            margin-bottom:
              14px;

          }



          .highlight-location,
          .highlight-oqc {

            color:
              #111;

            font-family:
              Arial,
              "TH Sarabun New",
              sans-serif;

            font-size:
              41px;

            line-height:
              1.02;

            font-weight:
              900;

            white-space:
              nowrap;

          }



          .highlight-location {

            padding-left:
              0;

          }



          .highlight-oqc {

            padding-left:
              0;

            min-width:
              0;

          }



          /* ==========================================
             META
          =========================================== */

          .meta-grid {

            display:
              grid;

            grid-template-columns:
              1.05fr
              0.95fr
              0.35fr
              175px;

            column-gap:
              18px;

            align-items:
              start;

            margin-top:
              0;

            margin-bottom:
              3px;

          }



          .meta-left {

            grid-column:
              1;

          }



          .meta-center {

            grid-column:
              2;

          }



          .id-qr-block {

            grid-column:
              4;

            display:
              flex;

            flex-direction:
              column;

            align-items:
              center;

            justify-content:
              flex-start;

            margin-top:
              0;

            padding-top:
              0;

          }



          .meta-row {

            display:
              grid;

            grid-template-columns:
              125px
              minmax(0, 1fr);

            column-gap:
              8px;

            align-items:
              baseline;

            min-height:
              22px;

            margin-bottom:
              3px;

          }



          .meta-row .label {

            color:
              #64748b;

            font-size:
              16px;

            line-height:
              1.15;

            font-weight:
              700;

            white-space:
              nowrap;

          }



          .meta-row .value {

            color:
              #111;

            font-size:
              16px;

            line-height:
              1.15;

            font-weight:
              800;

            word-break:
              break-word;

          }



          .employee-row {

            align-items:
              start;

          }



          .employee-value {

            display:
              flex;

            flex-direction:
              column;

            row-gap:
              3px;

          }



          .remark-row {

            margin-top:
              2px;

          }



          .pcs {

            margin-left:
              5px;

            font-size:
              14px;

          }



          /* ==========================================
             ID QR
          =========================================== */

          .id-qr-img {

            display:
              block;

            width:
              68px;

            height:
              68px;

            object-fit:
              contain;

            margin:
              0 auto 4px;

          }



          .id-info {

            width:
              175px;

            font-size:
              13px;

            line-height:
              1.3;

            color:
              #111;

            text-align:
              center;

            white-space:
              nowrap;

          }



          .id-info > div {

            text-align:
              center;

            margin-bottom:
              2px;

          }



          /* ==========================================
             TABLE
          =========================================== */

          .table-area {

            flex:
              0 0 auto;

            width:
              100%;

            margin-top:
              5px;

          }



          .main-table {

            width:
              100%;

            border-collapse:
              collapse;

            table-layout:
              fixed;

          }



          .main-table th,
          .main-table td {

            border:
              1px solid #333;

          }



          .main-table th {

            height:
              31px;

            padding:
              4px 6px;

            background:
              #f4f4f4;

            color:
              #111;

            font-size:
              15px;

            line-height:
              1.1;

            font-weight:
              500;

            text-align:
              center;

            vertical-align:
              middle;

          }



          .main-table tbody tr {

            height:
              82px;

          }



          .main-table td {

            height:
              82px;

            padding:
              7px;

            color:
              #111;

            font-size:
              15px;

            line-height:
              1.25;

            vertical-align:
              top;

            overflow-wrap:
              anywhere;

            word-break:
              break-word;

          }



          .col-no {

            width:
              56px;

          }



          .col-lot {

            width:
              175px;

          }



          .col-box {

            width:
              148px;

          }



          .col-total {

            width:
              148px;

          }



          .col-qr {

            width:
              145px;

          }



          .row-no {

            text-align:
              center;

          }



          .lot-cell {

            text-align:
              left;

            font-weight:
              500;

          }



          .box-cell {

            text-align:
              left;

          }



          .total-cell {

            text-align:
              right;

            font-weight:
              500;

          }



          .cell-line {

            line-height:
              1.35;

            margin-bottom:
              3px;

          }



          .qr-cell {

            text-align:
              center;

            vertical-align:
              middle !important;

            padding:
              4px !important;

          }



          .qr-img {

            display:
              inline-block;

            width:
              72px;

            height:
              72px;

            object-fit:
              contain;

          }



          .empty-row td {

            height:
              82px;

            background:
              #fff;

          }



          /* ==========================================
             FOOTER

             ขยายเข้าพื้นที่ Total Qty อีกนิด
          =========================================== */

          .bottom-bar {

            flex:
              0 0 auto;

            min-height:
              35px;

            margin-top:
              auto;

            padding:
              7px 2px 0;

            display:
              grid;

            /*
              เดิม 79 / 21
              รอบนี้ 82 / 18
            */
            grid-template-columns:
              minmax(0, 82%)
              minmax(0, 18%);

            column-gap:
              6px;

            align-items:
              end;

          }



          .bottom-left {

            color:
              #64748b;

            /*
              เดิม 23px
              เพิ่มเป็น 25px
            */
            font-size:
              25px;

            line-height:
              1.05;

            font-weight:
              400;

            white-space:
              nowrap;

          }



          .bottom-left b {

            color:
              #111;

            font-weight:
              900;

          }



          .bottom-right {

            color:
              #111;

            font-size:
              14px;

            line-height:
              1.1;

            font-weight:
              800;

            white-space:
              nowrap;

            text-align:
              right;

          }


        </style>

      </head>


      <body>

        ${pagesHtml}

      </body>


      </html>
    `;

      /* =====================================================
       PUPPETEER
    ===================================================== */

      browser = await puppeteer.launch({
        headless: true,

        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });

      const page = await browser.newPage();

      await page.setContent(html, {
        waitUntil: "networkidle0",
      });

      /* =====================================================
       WAIT FONT + IMAGE
    ===================================================== */

      await page.evaluate(async () => {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }

        const images = Array.from(document.images);

        await Promise.all(
          images.map((img) => {
            if (img.complete) {
              return Promise.resolve();
            }

            return new Promise((resolve) => {
              img.onload = resolve;

              img.onerror = resolve;
            });
          })
        );
      });

      /* =====================================================
       PDF
    ===================================================== */

      const pdfBuffer = await page.pdf({
        format: "A4",

        landscape: true,

        printBackground: true,

        preferCSSPageSize: true,

        margin: {
          top: "5mm",

          right: "5mm",

          bottom: "5mm",

          left: "5mm",
        },
      });

      /* =====================================================
       RESPONSE
    ===================================================== */

      res.setHeader("Content-Type", "application/pdf");

      res.setHeader("Content-Disposition", 'inline; filename="FullLabel.pdf"');

      return res.send(pdfBuffer);
    } catch (error) {
      console.error("printFullLabel error:", error);

      return res.status(500).send({
        error: error?.message || "Cannot generate full label PDF",
      });
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  },

  printPalletLabel: async (req, res) => {
    let browser;

    try {
      // =====================================================
      // PUPPETEER
      // =====================================================

      const { default: puppeteer } = await import("puppeteer");

      // =====================================================
      // REQUEST
      // =====================================================

      const { palletId } = req.body || {};

      if (palletId == null) {
        return res.status(400).send({
          message: "missing_palletId",
        });
      }

      const palletIdInt = Number(palletId);

      if (!Number.isInteger(palletIdInt) || palletIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }

      // =====================================================
      // CONFIG
      // =====================================================

      const CHUNK_SIZE = 500;

      const ROWS_PER_PAGE = 4;

      // #####################################################
      //
      // HELPERS
      //
      // #####################################################

      // =====================================================
      // ESCAPE HTML
      // =====================================================

      const escapeHtml = (value) => {
        return String(value ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");
      };

      // =====================================================
      // FORMAT NUMBER
      // =====================================================

      const formatNumber = (value) => {
        const n = Number(value || 0);

        if (!Number.isFinite(n)) {
          return "0";
        }

        return n.toLocaleString("en-US");
      };

      // =====================================================
      // FORMAT DATE
      // =====================================================

      const formatDateDMY = (value) => {
        if (!value) {
          return "";
        }

        const d = new Date(value);

        if (Number.isNaN(d.getTime())) {
          return "";
        }

        return (
          `${d.getDate()}/` + `${d.getMonth() + 1}/` + `${d.getFullYear()}`
        );
      };

      // =====================================================
      // SHORT LOT NO
      // =====================================================

      const getShortLotNo = (lotNo) => {
        const raw = String(lotNo || "").trim();

        if (!raw) {
          return "";
        }

        if (raw.length >= 6) {
          return raw.slice(1, 6);
        }

        return raw;
      };

      // =====================================================
      // ARRAY CHUNK
      // =====================================================

      const chunkArray = (arr, size) => {
        const result = [];

        for (let i = 0; i < arr.length; i += size) {
          result.push(arr.slice(i, i + size));
        }

        return result;
      };

      // =====================================================
      // QTY MULTIPLY
      // =====================================================

      const qtyMultiplyList = (qtyList = []) => {
        const qtyMap = new Map();

        for (const qty of qtyList) {
          const n = Number(qty || 0);

          qtyMap.set(n, (qtyMap.get(n) || 0) + 1);
        }

        return Array.from(qtyMap.entries()).map(([qty, count]) => ({
          qty: qty,

          count: count,

          text: `${formatNumber(qty)} x ${count}`,
        }));
      };

      // =====================================================
      // IMAGE BUFFER -> DATA URI
      // =====================================================

      const toPngDataUri = (buffer) => {
        return "data:image/png;base64," + buffer.toString("base64");
      };

      // =====================================================
      // BARCODE
      // =====================================================

      const generateBarcodeDataUrl = async (text, opts = {}) => {
        const png = await bwipjs.toBuffer({
          bcid: "code128",

          text: String(text || ""),

          scale: opts.scale || 2,

          height: opts.height || 18,

          includetext: false,

          textxalign: "center",

          backgroundcolor: "FFFFFF",
        });

        return toPngDataUri(png);
      };

      // =====================================================
      // QR CODE
      // =====================================================

      const generateQrDataUrl = async (text, width = 150) => {
        return await QRCode.toDataURL(
          String(text ?? ""),

          {
            errorCorrectionLevel: "M",

            margin: 1,

            width: width,
          }
        );
      };

      // =====================================================
      // PAD RIGHT
      // =====================================================

      const padRight = (value, len) => {
        return String(value ?? "")
          .padEnd(len, " ")
          .slice(0, len);
      };

      // =====================================================
      // PAD LEFT
      // =====================================================

      const padLeft = (value, len) => {
        return String(value ?? "")
          .padStart(len, " ")
          .slice(-len);
      };

      // =====================================================
      // STOCK IN QR TEXT
      // =====================================================

      const buildStockInQrText = ({ oqcLotNo, dieNo, lotNo, totalQty }) => {
        const oqcPart = padRight(oqcLotNo || "", 6);

        const scPart = padRight("", 1);

        const diePart = padRight(dieNo || "", 10);

        const lotPart = padRight(lotNo || "", 12);

        const qtyPart = padLeft(totalQty == null ? "" : String(totalQty), 13);

        return oqcPart + scPart + diePart + lotPart + qtyPart;
      };

      // =====================================================
      // ISSUE D/O QR TEXT
      // =====================================================

      const buildIssueDoQrText = ({ lotNo, dieNo, oqcLotNo, idPallet }) => {
        const lotPart = padRight(lotNo || "", 8);

        const diePart = padRight(dieNo || "", 5);

        const boxQtyPart = padRight("", 3);

        const oqcPalletPart = padRight(
          `${oqcLotNo || ""}/${idPallet || ""}`,
          15
        );

        const remarkPart = padRight("", 15);

        return lotPart + diePart + boxQtyPart + oqcPalletPart + remarkPart;
      };

      // #####################################################
      //
      // 1. LOAD PALLET
      //
      // #####################################################

      const pallet = await prisma.pallet.findUnique({
        where: {
          id: palletIdInt,
        },

        include: {
          User: true,

          MapAreaRack: {
            include: {
              Area: true,

              Rack: true,
            },
          },
        },
      });

      if (!pallet) {
        return res.status(404).send({
          message: "pallet_not_found",
        });
      }

      // =====================================================
      // PALLET NO
      // =====================================================

      const idPallet = String(pallet.palletNoId || "").trim();

      // =====================================================
      // LABEL TYPE
      // =====================================================

      const labelType =
        String(pallet.labelType || "FG")
          .trim()
          .toUpperCase() || "FG";

      // =====================================================
      // LOCATION
      //
      // Rack + Area
      //
      // F + 105
      // =
      // F105
      // =====================================================

      // LOCATION
      const areaName = String(pallet?.MapAreaRack?.Area?.name || "").trim();

      const rackName = String(pallet?.MapAreaRack?.Rack?.name || "").trim();

      const rackNameUpper = rackName.toUpperCase();

      let displayLocation = "";

      // Pending = ____
      if (rackNameUpper === "PENDING") {
        displayLocation = "________";
      }
      // Normal = Rack + Area
      else if (rackName || areaName) {
        displayLocation = `${rackName}${areaName}`;
      }
      // Fallback
      else {
        displayLocation = String(pallet.mapAreaRackId || "");
      }

      // #####################################################
      //
      // 2. LOAD ALL HEADER
      //
      // #####################################################

      const headers = [];

      let lastHeaderId = 0;

      while (true) {
        const chunk = await prisma.headerIssue.findMany({
          where: {
            palletId: palletIdInt,

            status: "use",

            id: {
              gt: lastHeaderId,
            },
          },

          orderBy: {
            id: "asc",
          },

          take: CHUNK_SIZE,
        });

        if (chunk.length === 0) {
          break;
        }

        headers.push(...chunk);

        lastHeaderId = Number(chunk[chunk.length - 1].id);
      }

      if (headers.length === 0) {
        return res.status(404).send({
          message: "header_issue_not_found",
        });
      }

      // #####################################################
      //
      // 3. LOAD GROUP MASTER
      //
      // #####################################################

      const groupIds = [
        ...new Set(
          headers
            .map((header) => Number(header.groupId))
            .filter((id) => Number.isInteger(id) && id > 0)
        ),
      ];

      const groups = [];

      for (let i = 0; i < groupIds.length; i += CHUNK_SIZE) {
        const groupIdChunk = groupIds.slice(i, i + CHUNK_SIZE);

        const groupChunk = await prisma.group.findMany({
          where: {
            id: {
              in: groupIdChunk,
            },
          },

          select: {
            id: true,

            name: true,
          },
        });

        groups.push(...groupChunk);
      }

      const groupById = new Map();

      for (const group of groups) {
        groupById.set(Number(group.id), group);
      }

      // #####################################################
      //
      // 4. LOAD HEADER USER
      //
      // #####################################################

      const headerUserIds = [
        ...new Set(
          headers
            .map((header) => Number(header.userId))
            .filter((id) => Number.isInteger(id) && id > 0)
        ),
      ];

      const headerUsers = [];

      for (let i = 0; i < headerUserIds.length; i += CHUNK_SIZE) {
        const ids = headerUserIds.slice(i, i + CHUNK_SIZE);

        const userChunk = await prisma.user.findMany({
          where: {
            id: {
              in: ids,
            },
          },

          select: {
            id: true,

            empNo: true,

            name: true,
          },
        });

        headerUsers.push(...userChunk);
      }

      const userById = new Map();

      for (const user of headerUsers) {
        userById.set(Number(user.id), user);
      }

      // #####################################################
      //
      // 5. BUILD LABEL PAGE
      //
      // 1 Header = 1 Label No.
      //
      // 4 Lot / Page
      //
      // #####################################################

      const allLabelPages = [];

      for (const header of headers) {
        const headerId = Number(header.id);

        const labelNo = String(header.labelNo || "").trim();

        if (!labelNo) {
          continue;
        }

        // ===================================================
        // HEADER GROUP
        // ===================================================

        const headerGroup = groupById.get(Number(header.groupId)) || null;

        const groupName = String(headerGroup?.name || "")
          .trim()
          .toUpperCase();

        // ===================================================
        // REAL OQC LOT NO.
        //
        // HeaderIssue.controlLot
        // ===================================================

        const realControlLot = String(header.controlLot || "").trim();

        // ###################################################
        //
        // OQC / QR RULE
        //
        // ###################################################
        //
        // CASE 1
        //
        // WIP + ANY GROUP
        //
        // Document OQC     = HIDE
        // Stock In QR      = HIDE (-)
        // Issue D/O QR     = HIDE (-)
        //
        //
        // CASE 2
        //
        // FG + LAMINATION
        //
        // Document OQC     = HIDE
        // Stock In QR      = SHOW
        // Issue D/O QR     = SHOW
        //
        // QR OQC VALUE
        // = Rack + Area
        // = F105
        //
        //
        // CASE 3
        //
        // FG + GENERAL / STATOR
        //
        // Document OQC     = controlLot
        // Stock In QR      = SHOW
        // Issue D/O QR     = SHOW
        //
        // QR OQC VALUE
        // = controlLot
        //
        // ###################################################

        const isWip = labelType === "WIP";

        const isFgLamination = labelType === "FG" && groupName === "LAMINATION";

        // ===================================================
        // OQC บนเอกสาร
        // ===================================================
        //
        // WIP = ไม่ Show
        //
        // FG + Lamination = ไม่ Show
        //
        // FG + General/Stator = Show
        //
        // ===================================================

        const showOqcLotNo = !isWip && !isFgLamination;

        // ===================================================
        // SHOW QR
        // ===================================================
        //
        // WIP
        // = ไม่ Show QR
        //
        // FG
        // = Show QR
        //
        // ===================================================

        const showQrCode = !isWip;

        // ===================================================
        // VALUE ที่ใช้ใน QR
        // ===================================================
        //
        // FG + Lamination
        // = F105
        //
        // FG + General / Stator
        // = controlLot
        //
        // WIP ไม่ได้ใช้ เพราะ QR ถูก Hide
        //
        // ===================================================

        const qrOqcLotNo = isFgLamination ? displayLocation : realControlLot;

        // ===================================================
        // HEADER USER
        // ===================================================

        const headerUser =
          userById.get(Number(header.userId)) || pallet.User || null;

        // ===================================================
        // LOAD BOX
        // ===================================================

        const boxes = [];

        let lastBoxId = 0;

        while (true) {
          const boxChunk = await prisma.box.findMany({
            where: {
              headerId: headerId,

              status: "use",

              id: {
                gt: lastBoxId,
              },
            },

            orderBy: {
              id: "asc",
            },

            take: CHUNK_SIZE,
          });

          if (boxChunk.length === 0) {
            break;
          }

          boxes.push(...boxChunk);

          lastBoxId = Number(boxChunk[boxChunk.length - 1].id);
        }

        if (boxes.length === 0) {
          continue;
        }

        // ===================================================
        // LOAD FRACTION MAP
        // ===================================================

        const fractionBoxIdSet = new Set();

        for (let i = 0; i < boxes.length; i += CHUNK_SIZE) {
          const boxIds = boxes
            .slice(i, i + CHUNK_SIZE)
            .map((box) => Number(box.id));

          const fractionMaps = await prisma.mapHeaderIssueFraction.findMany({
            where: {
              headerId: headerId,

              status: "use",

              boxId: {
                in: boxIds,
              },
            },

            select: {
              boxId: true,
            },
          });

          for (const map of fractionMaps) {
            fractionBoxIdSet.add(Number(map.boxId));
          }
        }

        // ===================================================
        // GROUP BY LOT
        // ===================================================

        const groupMap = new Map();

        const addRowToGroup = (box, kind) => {
          const shortLotNo = getShortLotNo(box.lotNo || "");

          const key = shortLotNo || "-";

          if (!groupMap.has(key)) {
            groupMap.set(key, {
              lotNo: shortLotNo || "-",

              dwg: String(box.dwg || "").trim(),

              dieNo: String(box.dieNo || "").trim(),

              itemNo: String(box.itemNo || "").trim(),

              itemName: String(box.itemName || "").trim(),

              fullQtyList: [],

              partialQtyList: [],
            });
          }

          const target = groupMap.get(key);

          const qty = Number(box.qty || 0);

          if (kind === "FULL") {
            target.fullQtyList.push(qty);
          } else {
            target.partialQtyList.push(qty);
          }
        };

        // ===================================================
        // ADD BOX
        // ===================================================

        for (const box of boxes) {
          const isFraction = fractionBoxIdSet.has(Number(box.id));

          addRowToGroup(
            box,

            isFraction ? "PARTIAL" : "FULL"
          );
        }

        // ===================================================
        // BUILD GROUP ROW
        // ===================================================

        let groupedRows = Array.from(groupMap.values()).map((group, index) => {
          const fullQtyItems = qtyMultiplyList(group.fullQtyList);

          const partialQtyItems = qtyMultiplyList(group.partialQtyList);

          const fullTotal = group.fullQtyList.reduce(
            (sum, qty) => sum + Number(qty || 0),
            0
          );

          const partialTotal = group.partialQtyList.reduce(
            (sum, qty) => sum + Number(qty || 0),
            0
          );

          return {
            no: index + 1,

            lotNo: group.lotNo,

            dwg: group.dwg,

            dieNo: group.dieNo,

            itemNo: group.itemNo,

            itemName: group.itemName,

            fullBoxText: fullQtyItems.map((item) => item.text),

            partialBoxText: partialQtyItems.map((item) => item.text),

            totalQty: fullTotal + partialTotal,
          };
        });

        // ===================================================
        // SORT LOT
        // ===================================================

        groupedRows = groupedRows.sort((a, b) => {
          return String(a.lotNo).localeCompare(
            String(b.lotNo),

            undefined,

            {
              numeric: true,

              sensitivity: "base",
            }
          );
        });

        groupedRows = groupedRows.map((row, index) => ({
          ...row,

          no: index + 1,
        }));

        // ===================================================
        // HEADER MAIN INFO
        // ===================================================

        const firstAnyRow = groupedRows[0] || null;

        const itemNoForBarcode = firstAnyRow?.itemNo || header.itemNo || "";

        const itemName = header.itemName || firstAnyRow?.itemName || "";

        const specialCode = String(header.specialCode || "").trim();

        // ===================================================
        // ITEM BARCODE
        // ===================================================

        const topLeftBarcode = await generateBarcodeDataUrl(
          itemNoForBarcode,

          {
            scale: 3,

            height: 28,
          }
        );

        // ===================================================
        // PALLET + LABEL QR
        //
        // ตัวนี้ยังแสดงทุก Case
        // ===================================================

        const idPalletLabelQrText = `${idPallet}\t${labelNo}`;

        const idPalletLabelQr = await generateQrDataUrl(
          idPalletLabelQrText,

          140
        );

        // ===================================================
        // GENERATE QR PER LOT
        // ===================================================

        const groupedRowsWithQr = [];

        for (const row of groupedRows) {
          // =================================================
          // DEFAULT
          // =================================================

          let stockInQrText = "";

          let issueDoQrText = "";

          let stockInQr = null;

          let issueDoQr = null;

          // =================================================
          // WIP
          //
          // ไม่สร้าง QR
          // =================================================

          if (showQrCode) {
            // ===============================================
            // STOCK IN QR
            // ===============================================

            stockInQrText = buildStockInQrText({
              oqcLotNo: qrOqcLotNo,

              dieNo: row.dieNo || "",

              lotNo: row.lotNo || "",

              totalQty: row.totalQty || 0,
            });

            // ===============================================
            // ISSUE D/O QR
            // ===============================================

            issueDoQrText = buildIssueDoQrText({
              lotNo: row.lotNo || "",

              dieNo: row.dieNo || "",

              oqcLotNo: qrOqcLotNo,

              idPallet: idPallet,
            });

            // ===============================================
            // GENERATE IMAGE
            // ===============================================

            stockInQr = await generateQrDataUrl(stockInQrText);

            issueDoQr = await generateQrDataUrl(issueDoQrText);
          }

          groupedRowsWithQr.push({
            ...row,

            showQrCode: showQrCode,

            stockInQrText: stockInQrText,

            issueDoQrText: issueDoQrText,

            stockInQr: stockInQr,

            issueDoQr: issueDoQr,
          });
        }

        // ===================================================
        // GRAND TOTAL
        // ===================================================

        const grandTotalQty = groupedRowsWithQr.reduce((sum, row) => {
          return sum + Number(row.totalQty || 0);
        }, 0);

        // ===================================================
        // 4 LOT / PAGE
        // ===================================================

        const pageGroups =
          groupedRowsWithQr.length > 0
            ? chunkArray(groupedRowsWithQr, ROWS_PER_PAGE)
            : [[]];

        // ===================================================
        // BUILD PAGE DATA
        // ===================================================

        for (let pageIndex = 0; pageIndex < pageGroups.length; pageIndex++) {
          allLabelPages.push({
            // ===============================================
            // PALLET
            // ===============================================

            palletId: pallet.id,

            palletNoId: idPallet,

            palletDate: pallet.date,

            labelType: labelType,

            location: displayLocation,

            // ===============================================
            // HEADER
            // ===============================================

            headerId: header.id,

            labelNo: labelNo,

            // ===============================================
            // GROUP
            // ===============================================

            groupId: header.groupId,

            groupName: headerGroup?.name || "",

            // ===============================================
            // OQC SETTINGS
            // ===============================================

            realControlLot: realControlLot,

            // ค่า OQC ที่แสดงในเอกสาร
            // ถ้าไม่ Show จะเป็น ""
            documentOqcLotNo: showOqcLotNo ? realControlLot : "",

            showOqcLotNo: showOqcLotNo,

            qrOqcLotNo: qrOqcLotNo,

            showQrCode: showQrCode,

            // ===============================================
            // OTHER HEADER DATA
            // ===============================================

            moveMentThreeMonth: header.moveMentThreeMonth,

            itemNo: itemNoForBarcode,

            itemName: itemName,

            specialCode: specialCode,

            // ===============================================
            // USER
            // ===============================================

            employeeEmpNo: headerUser?.empNo || "",

            employeeName: headerUser?.name || "",

            // ===============================================
            // BARCODE / QR
            // ===============================================

            topLeftBarcode: topLeftBarcode,

            idPalletLabelQr: idPalletLabelQr,

            // ===============================================
            // TOTAL
            // ===============================================

            grandTotalQty: grandTotalQty,

            // ===============================================
            // PAGE
            // ===============================================

            rows: pageGroups[pageIndex],

            pageNo: pageIndex + 1,

            totalPage: pageGroups.length,
          });
        }
      }

      // =====================================================
      // NO LABEL PAGE
      // =====================================================

      if (allLabelPages.length === 0) {
        return res.status(404).send({
          message: "label_document_not_found",
        });
      }

      // #####################################################
      //
      // HTML HELPERS
      //
      // #####################################################

      // =====================================================
      // QTY CELL
      // =====================================================

      const renderQtyCell = (items) => {
        if (!items || !items.length) {
          return `
            <div class="cell-line">
              -
            </div>
          `;
        }

        return items
          .map((text) => {
            return `
                <div class="cell-line">
                  ${escapeHtml(text)}
                </div>
              `;
          })
          .join("");
      };

      // =====================================================
      // QR CELL
      //
      // WIP
      // -> -
      //
      // FG
      // -> QR
      // =====================================================

      const renderQrCell = (showQrCode, qrImage) => {
        if (!showQrCode || !qrImage) {
          return `
            <div class="no-qr">
              -
            </div>
          `;
        }

        return `
          <img
            class="qr-img"
            src="${qrImage}"
          />
        `;
      };

      // =====================================================
      // EMPTY ROW
      // =====================================================

      const renderEmptyRow = () => {
        return `
            <tr class="empty-row">
  
              <td>&nbsp;</td>
  
              <td>&nbsp;</td>
  
              <td>&nbsp;</td>
  
              <td>&nbsp;</td>
  
              <td>&nbsp;</td>
  
              <td>&nbsp;</td>
  
              <td>&nbsp;</td>
  
            </tr>
          `;
      };

      // =====================================================
      // TABLE ROW
      // =====================================================

      const renderTableRows = (rows) => {
        const htmlRows = [];

        for (let i = 0; i < ROWS_PER_PAGE; i++) {
          const row = rows[i];

          if (!row) {
            htmlRows.push(renderEmptyRow());

            continue;
          }

          htmlRows.push(`
            <tr class="data-row">
  
              <td class="row-no">
  
                ${escapeHtml(row.no)}
  
              </td>
  
  
              <td class="lot-cell">
  
                ${escapeHtml(row.lotNo)}
  
              </td>
  
  
              <td class="box-cell">
  
                ${renderQtyCell(row.fullBoxText)}
  
              </td>
  
  
              <td class="box-cell">
  
                ${renderQtyCell(row.partialBoxText)}
  
              </td>
  
  
              <td class="total-cell">
  
                ${escapeHtml(formatNumber(row.totalQty))}
  
              </td>
  
  
              <td class="qr-cell">
  
                ${renderQrCell(row.showQrCode, row.stockInQr)}
  
              </td>
  
  
              <td class="qr-cell">
  
                ${renderQrCell(row.showQrCode, row.issueDoQr)}
  
              </td>
  
            </tr>
          `);
        }

        return htmlRows.join("");
      };

      // =====================================================
      // RENDER PAGE
      // =====================================================

      const renderPage = (pageData) => {
        const rows = pageData.rows || [];

        const firstRow = rows[0] || null;

        const dwgNo = firstRow?.dwg || "";

        const dieNo = firstRow?.dieNo || "";

        return `
          <section class="page">
  
            <div class="sheet">
  
  
              <!-- =========================================
                   TOP HEADER
              ========================================== -->
  
              <div class="top-header">
  
  
                <div class="barcode-wrap">
  
                  <img
                    class="top-barcode"
                    src="${pageData.topLeftBarcode}"
                  />
  
                </div>
  
  
                <div class="top-center">
  
                  <div class="item-no">
  
                    ${escapeHtml(pageData.itemNo)}
  
                  </div>
  
  
                <div
                  class="item-name-line"
                  data-has-special-code="${
                    pageData.specialCode
                      ? "true"
                      : "false"
                  }"
                >

                  <span class="item-name-content">
                    ${escapeHtml(pageData.itemName)}${
                      pageData.specialCode
                        ? `&nbsp;&nbsp;&nbsp;${escapeHtml(
                            pageData.specialCode
                          )}`
                        : ""
                    }
                  </span>

                </div>
  
                </div>
  
  
                <div class="top-type">
  
                  ${escapeHtml(pageData.labelType)}
  
                </div>
  
  
              </div>
  
  
              <!-- =========================================
                   LOCATION / OQC
              ========================================== -->
  
              <div class="highlight-row">
  
  
                <div class="highlight-location">
  
                  Loc.
                  ${escapeHtml(pageData.location)}
  
                </div>
  
  
                ${
                  pageData.showOqcLotNo
                    ? `
                      <div class="highlight-oqc">
  
                        OQC Lot No.&nbsp;
  
                        ${escapeHtml(pageData.documentOqcLotNo)}
  
                      </div>
                    `
                    : `
                      <div class="highlight-oqc-empty">
                        &nbsp;
                      </div>
                    `
                }
  
  
                <div></div>
  
  
              </div>
  
  
              <!-- =========================================
                   META + PALLET / LABEL QR
              ========================================== -->
  
              <div class="meta-grid">
  
  
                <div class="meta-left">
  
  
                  <div class="meta-row">
  
                    <span class="label">
                      Date :
                    </span>
  
                    <span class="value">
  
                      ${escapeHtml(formatDateDMY(pageData.palletDate))}
  
                    </span>
  
                  </div>
  
  
                  <div class="meta-row employee-row">
  
                    <span class="label">
                      Employee. :
                    </span>
  
  
                    <span class="value employee-value">
  
                      <span>
  
                        ${escapeHtml(pageData.employeeEmpNo)}
  
                      </span>
  
  
                      <span>
  
                        ${escapeHtml(pageData.employeeName)}
  
                      </span>
  
                    </span>
  
                  </div>
  
  
                  <div class="meta-row remark-row">
  
                    <span class="label">
                      Remark
                    </span>
  
                    <span class="value">
                      &nbsp;
                    </span>
  
                  </div>
  
  
                </div>
  
  
                <div class="meta-center">
  
  
                  <div class="meta-row">
  
                    <span class="label">
                      Dwg.No.
                    </span>
  
                    <span class="value">
  
                      ${escapeHtml(dwgNo)}
  
                    </span>
  
                  </div>
  
  
                  <div class="meta-row">
  
                    <span class="label">
                      Die No.
                    </span>
  
                    <span class="value">
  
                      ${escapeHtml(dieNo)}
  
                    </span>
  
                  </div>
  
  
                  <div class="meta-row">
  
                    <span class="label">
                      Total Qty
                    </span>
  
                    <span class="value">
  
                      ${escapeHtml(formatNumber(pageData.grandTotalQty))}
  
                      <span class="pcs">
                        pcs
                      </span>
  
                    </span>
  
                  </div>
  
  
                </div>
  
  
                <!-- =====================================
                     PALLET / LABEL QR
                ====================================== -->
  
                <div class="id-qr-block">
  
  
                  <img
                    class="id-qr-img"
                    src="${pageData.idPalletLabelQr}"
                  />
  
  
                  <div class="id-info">
  
  
                    <div>
  
                      ID Pallet :
                      ${escapeHtml(pageData.palletNoId)}
  
                    </div>
  
  
                    <div>
  
                      Label No :
                      ${escapeHtml(pageData.labelNo)}
  
                    </div>
  
  
                    ${
                      pageData.totalPage > 1
                        ? `
                          <div class="page-info">
  
                            Page
                            ${pageData.pageNo}
                            /
                            ${pageData.totalPage}
  
                          </div>
                        `
                        : ""
                    }
  
  
                  </div>
  
  
                </div>
  
  
              </div>
  
  
              <!-- =========================================
                   TABLE
              ========================================== -->
  
              <div class="table-area">
  
  
                <table class="main-table">
  
  
                  <thead>
  
                    <tr>
  
                      <th class="col-no">
                        No.
                      </th>
  
                      <th class="col-lot">
                        Lot No.
                      </th>
  
                      <th class="col-box">
                        Full Box
                      </th>
  
                      <th class="col-box">
                        Partial Box
                      </th>
  
                      <th class="col-total">
                        Total Qty
                      </th>
  
                      <th class="col-qr">
                        Stock in
                      </th>
  
                      <th class="col-qr">
                        Issue D/O
                      </th>
  
                    </tr>
  
                  </thead>
  
  
                  <tbody>
  
                    ${renderTableRows(rows)}
  
                  </tbody>
  
  
                </table>
  
  
              </div>
  
  
              <!-- =========================================
                   FOOTER
              ========================================== -->
  
              <div class="bottom-bar">
  
  
                <div class="bottom-left">
  
                  Normal movement within 3 month.
  
                  &nbsp;&nbsp;&nbsp;
  
                  If over, move within :
  
                  <b>
  
                    ${escapeHtml(pageData.moveMentThreeMonth || "-")}
  
                  </b>
  
                </div>
  
  
                <div class="bottom-right">
  
                  QA-02-001-A0646 Rev. C
  
                </div>
  
  
              </div>
  
  
            </div>
  
          </section>
        `;
      };

      // =====================================================
      // RENDER ALL PAGE
      // =====================================================

      const pagesHtml = allLabelPages
        .map((pageData) => renderPage(pageData))
        .join("");

      // #####################################################
      //
      // HTML
      //
      // #####################################################

      const html = `
        <!DOCTYPE html>
  
        <html>
  
        <head>
  
          <meta charset="UTF-8" />
  
  
          <style>
  
  
            @page {
  
              size:
                A4 landscape;
  
              margin:
                5mm;
  
            }
  
  
            * {
  
              box-sizing:
                border-box;
  
            }
  
  
            html,
            body {
  
              margin:
                0;
  
              padding:
                0;
  
              width:
                100%;
  
              font-family:
                Arial,
                "TH Sarabun New",
                sans-serif;
  
              color:
                #111;
  
            }
  
  
            body {
  
              font-size:
                14px;
  
            }
  
  
            /* ==========================================
               PAGE
            =========================================== */
  
            .page {
  
              width:
                100%;
  
              height:
                200mm;
  
              break-after:
                page;
  
              page-break-after:
                always;
  
            }
  
  
            .page:last-child {
  
              break-after:
                auto;
  
              page-break-after:
                auto;
  
            }
  
  
            .sheet {
  
              width:
                100%;
  
              height:
                200mm;
  
              border:
                2px solid #222;
  
              padding:
                8px 10px 8px;
  
              display:
                flex;
  
              flex-direction:
                column;
  
              position:
                relative;
  
            }
  
  
            /* ==========================================
               TOP
            =========================================== */
  
            .top-header {
  
              display:
                grid;
  
              grid-template-columns:
                300px
                minmax(0, 1fr)
                78px;
  
              column-gap:
                24px;
  
              align-items:
                start;
  
              min-height:
                106px;
  
              margin-bottom:
                3px;
  
            }
  
  
            .barcode-wrap {
  
              padding-top:
                5px;
  
            }
  
  
            .top-barcode {
  
              display:
                block;
  
              width:
                285px;
  
              height:
                72px;
  
              object-fit:
                fill;
  
            }
  
  
            .top-center {
  
              padding-top:
                1px;
  
              min-width:
                0;
  
            }
  
  
            .item-no {
  
              color:
                #111;
  
              font-size:
                48px;
  
              line-height:
                1;
  
              font-weight:
                900;
  
              letter-spacing:
                0.2px;
  
              white-space:
                nowrap;
  
              margin-bottom:
                13px;
  
            }
  
  
            .item-name-line {
              width: 100%;

              color: #111;

              font-size: 41px;
              line-height: 1.02;
              font-weight: 900;

              white-space: nowrap;

              overflow: visible;
            }

            .item-name-content {
              display: inline-block;

              white-space: nowrap;
            }
  
  
            .top-type {
  
              color:
                #111;
  
              text-align:
                right;
  
              font-size:
                36px;
  
              line-height:
                1;
  
              font-weight:
                900;
  
              padding-top:
                9px;
  
            }
  
  
            /* ==========================================
               LOCATION + OQC
            =========================================== */
  
            .highlight-row {
  
              display:
                grid;
  
              grid-template-columns:
                300px
                minmax(0, 1fr)
                78px;
  
              column-gap:
                24px;
  
              align-items:
                center;
  
              min-height:
                51px;
  
              margin-top:
                0;
  
              margin-bottom:
                14px;
  
            }
  
  
            .highlight-location,
            .highlight-oqc {
  
              color:
                #111;
  
              font-family:
                Arial,
                "TH Sarabun New",
                sans-serif;
  
              font-size:
                41px;
  
              line-height:
                1.02;
  
              font-weight:
                900;
  
              white-space:
                nowrap;
  
            }
  
  
            .highlight-oqc-empty {
  
              min-height:
                41px;
  
            }
  
  
            /* ==========================================
               META
            =========================================== */
  
            .meta-grid {
  
              display:
                grid;
  
              grid-template-columns:
                1.05fr
                0.95fr
                0.35fr
                175px;
  
              column-gap:
                18px;
  
              align-items:
                start;
  
              margin-top:
                0;
  
              margin-bottom:
                3px;
  
            }
  
  
            .meta-left {
  
              grid-column:
                1;
  
            }
  
  
            .meta-center {
  
              grid-column:
                2;
  
            }
  
  
            .id-qr-block {
  
              grid-column:
                4;
  
              display:
                flex;
  
              flex-direction:
                column;
  
              align-items:
                center;
  
              justify-content:
                flex-start;
  
              margin-top:
                0;
  
              padding-top:
                0;
  
            }
  
  
            .meta-row {
  
              display:
                grid;
  
              grid-template-columns:
                125px
                minmax(0, 1fr);
  
              column-gap:
                8px;
  
              align-items:
                baseline;
  
              min-height:
                22px;
  
              margin-bottom:
                3px;
  
            }
  
  
            .meta-row .label {
  
              color:
                #64748b;
  
              font-size:
                16px;
  
              line-height:
                1.15;
  
              font-weight:
                700;
  
              white-space:
                nowrap;
  
            }
  
  
            .meta-row .value {
  
              color:
                #111;
  
              font-size:
                16px;
  
              line-height:
                1.15;
  
              font-weight:
                800;
  
              word-break:
                break-word;
  
            }
  
  
            .employee-row {
  
              align-items:
                start;
  
            }
  
  
            .employee-value {
  
              display:
                flex;
  
              flex-direction:
                column;
  
              row-gap:
                3px;
  
            }
  
  
            .remark-row {
  
              margin-top:
                2px;
  
            }
  
  
            .pcs {
  
              margin-left:
                5px;
  
              font-size:
                14px;
  
            }
  
  
            /* ==========================================
               ID QR
            =========================================== */
  
            .id-qr-img {
  
              display:
                block;
  
              width:
                68px;
  
              height:
                68px;
  
              object-fit:
                contain;
  
              margin:
                0 auto 4px;
  
            }
  
  
            .id-info {
  
              width:
                175px;
  
              font-size:
                13px;
  
              line-height:
                1.3;
  
              color:
                #111;
  
              text-align:
                center;
  
              white-space:
                nowrap;
  
            }
  
  
            .id-info > div {
  
              text-align:
                center;
  
              margin-bottom:
                2px;
  
            }
  
  
            .page-info {
  
              color:
                #64748b;
  
              font-size:
                10px;
  
            }
  
  
            /* ==========================================
               TABLE
            =========================================== */
  
            .table-area {
  
              flex:
                0 0 auto;
  
              width:
                100%;
  
              margin-top:
                5px;
  
            }
  
  
            .main-table {
  
              width:
                100%;
  
              border-collapse:
                collapse;
  
              table-layout:
                fixed;
  
            }
  
  
            .main-table th,
            .main-table td {
  
              border:
                1px solid #333;
  
            }
  
  
            .main-table th {
  
              height:
                31px;
  
              padding:
                4px 6px;
  
              background:
                #f4f4f4;
  
              color:
                #111;
  
              font-size:
                15px;
  
              line-height:
                1.1;
  
              font-weight:
                500;
  
              text-align:
                center;
  
              vertical-align:
                middle;
  
            }
  
  
            .main-table tbody tr {
  
              height:
                82px;
  
            }
  
  
            .main-table td {
  
              height:
                82px;
  
              padding:
                7px;
  
              color:
                #111;
  
              font-size:
                15px;
  
              line-height:
                1.25;
  
              vertical-align:
                top;
  
              overflow-wrap:
                anywhere;
  
              word-break:
                break-word;
  
            }
  
  
            .col-no {
  
              width:
                56px;
  
            }
  
  
            .col-lot {
  
              width:
                175px;
  
            }
  
  
            .col-box {
  
              width:
                148px;
  
            }
  
  
            .col-total {
  
              width:
                148px;
  
            }
  
  
            .col-qr {
  
              width:
                145px;
  
            }
  
  
            .row-no {
  
              text-align:
                center;
  
            }
  
  
            .main-table td.lot-cell {
              text-align: left;

              font-size: 22px;

              font-weight: 900;

              line-height: 1.15;
            }
  
  
            .box-cell {
  
              text-align:
                left;
  
            }
  
  
            .total-cell {
  
              text-align:
                right;
  
              font-weight:
                500;
  
            }
  
  
            .cell-line {
  
              line-height:
                1.35;
  
              margin-bottom:
                3px;
  
            }
  
  
            .qr-cell {
  
              text-align:
                center;
  
              vertical-align:
                middle !important;
  
              padding:
                4px !important;
  
            }
  
  
            .qr-img {
  
              display:
                inline-block;
  
              width:
                72px;
  
              height:
                72px;
  
              object-fit:
                contain;
  
            }
  
  
            .no-qr {
  
              height:
                72px;
  
              display:
                flex;
  
              align-items:
                center;
  
              justify-content:
                center;
  
              color:
                #64748b;
  
              font-size:
                22px;
  
              font-weight:
                700;
  
            }
  
  
            .empty-row td {
  
              height:
                82px;
  
              background:
                #fff;
  
            }
  
  
            /* ==========================================
               FOOTER
            =========================================== */
  
            .bottom-bar {
  
              flex:
                0 0 auto;
  
              min-height:
                35px;
  
              margin-top:
                auto;
  
              padding:
                7px 2px 0;
  
              display:
                grid;
  
              grid-template-columns:
                minmax(0, 82%)
                minmax(0, 18%);
  
              column-gap:
                6px;
  
              align-items:
                end;
  
            }
  
  
            .bottom-left {
  
              color:
                #64748b;
  
              font-size:
                25px;
  
              line-height:
                1.05;
  
              font-weight:
                400;
  
              white-space:
                nowrap;
  
            }
  
  
            .bottom-left b {
  
              color:
                #111;
  
              font-weight:
                900;
  
            }
  
  
            .bottom-right {
  
              color:
                #111;
  
              font-size:
                14px;
  
              line-height:
                1.1;
  
              font-weight:
                800;
  
              white-space:
                nowrap;
  
              text-align:
                right;
  
            }
  
  
          </style>
  
        </head>
  
  
        <body>
  
          ${pagesHtml}
  
        </body>
  
  
        </html>
      `;

      // #####################################################
      //
      // PUPPETEER
      //
      // #####################################################

      browser = await puppeteer.launch({
        headless: true,

        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });

      const page = await browser.newPage();

      await page.setContent(
        html,

        {
          waitUntil: "networkidle0",
        }
      );

      // =====================================================
      // WAIT FONT + IMAGE
      // =====================================================

      await page.evaluate(async () => {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }

        const images = Array.from(document.images);

        await Promise.all(
          images.map((img) => {
            if (img.complete) {
              return Promise.resolve();
            }

            return new Promise((resolve) => {
              img.onload = resolve;

              img.onerror = resolve;
            });
          })
        );
      });



      await page.evaluate(() => {
        const rows =
          document.querySelectorAll(
            ".item-name-line"
          );
      
        rows.forEach((row) => {
          const el = row;
      
          const content =
            el.querySelector(
              ".item-name-content"
            );
      
          const sheet =
            el.closest(".sheet");
      
          if (!content || !sheet) {
            return;
          }
      
          const defaultFontSize = 41;
          const minFontSize = 22;
      
          // ทุก Header เริ่มด้วย 41px
          el.style.fontSize =
            `${defaultFontSize}px`;
      
          const hasSpecialCode =
            el.dataset.hasSpecialCode ===
            "true";
      
          // ไม่มี Special Code
          // ห้ามย่อ font
          if (!hasSpecialCode) {
            return;
          }
      
          // มี Special Code เท่านั้น
          // ถึงจะตรวจว่าข้อความเลยกรอบจริงหรือไม่
          const sheetRect =
            sheet.getBoundingClientRect();
      
          const rightLimit =
            sheetRect.right;
      
          let contentRect =
            content.getBoundingClientRect();
      
          // ยังไม่เลยกรอบจริง
          // ใช้ 41px เหมือนเดิม
          if (
            contentRect.right <=
            rightLimit
          ) {
            return;
          }
      
          // เลยกรอบจริงแล้ว
          // ค่อยลด font
          let fontSize =
            defaultFontSize;
      
          while (
            contentRect.right >
              rightLimit &&
            fontSize >
              minFontSize
          ) {
            fontSize -= 1;
      
            el.style.fontSize =
              `${fontSize}px`;
      
            contentRect =
              content.getBoundingClientRect();
          }
        });
      });


      // =====================================================
      // PDF
      // =====================================================

      const pdfBuffer = await page.pdf({
        format: "A4",

        landscape: true,

        printBackground: true,

        preferCSSPageSize: true,

        margin: {
          top: "5mm",

          right: "5mm",

          bottom: "5mm",

          left: "5mm",
        },
      });

      // =====================================================
      // RESPONSE
      // =====================================================

      const safePalletNo = String(pallet.palletNoId || pallet.id).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
      );

      res.setHeader("Content-Type", "application/pdf");

      res.setHeader(
        "Content-Disposition",
        `inline; filename="Pallet_${safePalletNo}_Label.pdf"`
      );

      return res.send(pdfBuffer);
    } catch (error) {
      console.error("printPalletLabel error:", {
        palletId: req.body?.palletId,

        message: error?.message,

        stack: error?.stack,
      });

      return res.status(500).send({
        error: error?.message || "Cannot generate Pallet Label PDF",
      });
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  },

  printLabelInPallet: async (req, res) => {
    let browser;

    try {
      // =====================================================
      // PUPPETEER
      // =====================================================

      const { default: puppeteer } = await import("puppeteer");

      // =====================================================
      // REQUEST
      // =====================================================

      const { palletId, headerId } = req.body || {};

      const palletIdInt = Number(palletId);

      const headerIdInt = Number(headerId);

      if (!Number.isInteger(palletIdInt) || palletIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }

      if (!Number.isInteger(headerIdInt) || headerIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_headerId",
        });
      }

      // =====================================================
      // CONFIG
      // =====================================================

      const CHUNK_SIZE = 500;

      const ROWS_PER_PAGE = 4;

      // #####################################################
      //
      // HELPERS
      //
      // #####################################################

      // =====================================================
      // ESCAPE HTML
      // =====================================================

      const escapeHtml = (value) => {
        return String(value ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");
      };

      // =====================================================
      // FORMAT NUMBER
      // =====================================================

      const formatNumber = (value) => {
        const n = Number(value || 0);

        if (!Number.isFinite(n)) {
          return "0";
        }

        return n.toLocaleString("en-US");
      };

      // =====================================================
      // FORMAT DATE
      // =====================================================

      const formatDateDMY = (value) => {
        if (!value) {
          return "";
        }

        const d = new Date(value);

        if (Number.isNaN(d.getTime())) {
          return "";
        }

        return (
          `${d.getDate()}/` + `${d.getMonth() + 1}/` + `${d.getFullYear()}`
        );
      };

      // =====================================================
      // SHORT LOT NO
      // =====================================================

      const getShortLotNo = (lotNo) => {
        const raw = String(lotNo || "").trim();

        if (!raw) {
          return "";
        }

        if (raw.length >= 6) {
          return raw.slice(1, 6);
        }

        return raw;
      };

      // =====================================================
      // ARRAY CHUNK
      // =====================================================

      const chunkArray = (arr, size) => {
        const result = [];

        for (let i = 0; i < arr.length; i += size) {
          result.push(arr.slice(i, i + size));
        }

        return result;
      };

      // =====================================================
      // QTY MULTIPLY
      // =====================================================

      const qtyMultiplyList = (qtyList = []) => {
        const qtyMap = new Map();

        for (const qty of qtyList) {
          const n = Number(qty || 0);

          qtyMap.set(n, (qtyMap.get(n) || 0) + 1);
        }

        return Array.from(qtyMap.entries()).map(([qty, count]) => ({
          qty: qty,

          count: count,

          text: `${formatNumber(qty)} x ${count}`,
        }));
      };

      // =====================================================
      // IMAGE BUFFER -> DATA URI
      // =====================================================

      const toPngDataUri = (buffer) => {
        return "data:image/png;base64," + buffer.toString("base64");
      };

      // =====================================================
      // BARCODE
      // =====================================================

      const generateBarcodeDataUrl = async (text, opts = {}) => {
        const png = await bwipjs.toBuffer({
          bcid: "code128",

          text: String(text || ""),

          scale: opts.scale || 2,

          height: opts.height || 18,

          includetext: false,

          textxalign: "center",

          backgroundcolor: "FFFFFF",
        });

        return toPngDataUri(png);
      };

      // =====================================================
      // QR CODE
      // =====================================================

      const generateQrDataUrl = async (text, width = 150) => {
        return await QRCode.toDataURL(
          String(text ?? ""),

          {
            errorCorrectionLevel: "M",

            margin: 1,

            width: width,
          }
        );
      };

      // =====================================================
      // PAD RIGHT
      // =====================================================

      const padRight = (value, len) => {
        return String(value ?? "")
          .padEnd(len, " ")
          .slice(0, len);
      };

      // =====================================================
      // PAD LEFT
      // =====================================================

      const padLeft = (value, len) => {
        return String(value ?? "")
          .padStart(len, " ")
          .slice(-len);
      };

      // =====================================================
      // STOCK IN QR TEXT
      // =====================================================

      const buildStockInQrText = ({ oqcLotNo, dieNo, lotNo, totalQty }) => {
        const oqcPart = padRight(oqcLotNo || "", 6);

        const scPart = padRight("", 1);

        const diePart = padRight(dieNo || "", 10);

        const lotPart = padRight(lotNo || "", 12);

        const qtyPart = padLeft(totalQty == null ? "" : String(totalQty), 13);

        return oqcPart + scPart + diePart + lotPart + qtyPart;
      };

      // =====================================================
      // ISSUE D/O QR TEXT
      // =====================================================

      const buildIssueDoQrText = ({ lotNo, dieNo, oqcLotNo, idPallet }) => {
        const lotPart = padRight(lotNo || "", 8);

        const diePart = padRight(dieNo || "", 5);

        const boxQtyPart = padRight("", 3);

        const oqcPalletPart = padRight(
          `${oqcLotNo || ""}/${idPallet || ""}`,
          15
        );

        const remarkPart = padRight("", 15);

        return lotPart + diePart + boxQtyPart + oqcPalletPart + remarkPart;
      };

      // #####################################################
      //
      // 1. LOAD PALLET
      //
      // #####################################################

      const pallet = await prisma.pallet.findUnique({
        where: {
          id: palletIdInt,
        },

        include: {
          User: true,

          MapAreaRack: {
            include: {
              Area: true,

              Rack: true,
            },
          },
        },
      });

      if (!pallet) {
        return res.status(404).send({
          message: "pallet_not_found",
        });
      }

      // =====================================================
      // PALLET NO
      // =====================================================

      const idPallet = String(pallet.palletNoId || "").trim();

      // =====================================================
      // LABEL TYPE
      // =====================================================

      const labelType =
        String(pallet.labelType || "FG")
          .trim()
          .toUpperCase() || "FG";

      // =====================================================
      // LOCATION
      // =====================================================

      const areaName = String(pallet?.MapAreaRack?.Area?.name || "").trim();

      const rackName = String(pallet?.MapAreaRack?.Rack?.name || "").trim();

      const rackNameUpper = rackName.toUpperCase();

      let displayLocation = "";

      if (rackNameUpper === "PENDING") {
        displayLocation = "________";
      } else if (rackName || areaName) {
        displayLocation = `${rackName}${areaName}`;
      } else {
        displayLocation = String(pallet.mapAreaRackId || "");
      }

      // #####################################################
      //
      // 2. LOAD HEADER
      //
      // ต้องเป็น Header ของ Pallet นี้จริง
      //
      // #####################################################

      const header = await prisma.headerIssue.findFirst({
        where: {
          id: headerIdInt,

          palletId: palletIdInt,

          status: "use",
        },
      });

      if (!header) {
        return res.status(404).send({
          message: "header_issue_not_found_in_pallet",
        });
      }

      const labelNo = String(header.labelNo || "").trim();

      if (!labelNo) {
        return res.status(404).send({
          message: "label_no_not_found",
        });
      }

      // #####################################################
      //
      // 3. LOAD GROUP
      //
      // #####################################################

      const headerGroup = await prisma.group.findFirst({
        where: {
          id: Number(header.groupId),
        },

        select: {
          id: true,

          name: true,
        },
      });

      const groupName = String(headerGroup?.name || "")
        .trim()
        .toUpperCase();

      // #####################################################
      //
      // 4. LOAD HEADER USER
      //
      // #####################################################

      const headerUser = await prisma.user.findFirst({
        where: {
          id: Number(header.userId),
        },

        select: {
          id: true,

          empNo: true,

          name: true,
        },
      });

      const printUser = headerUser || pallet.User || null;

      // =====================================================
      // CONTROL LOT
      // =====================================================

      const realControlLot = String(header.controlLot || "").trim();

      // =====================================================
      // DOCUMENT / QR RULE
      // =====================================================

      const isWip = labelType === "WIP";

      const isFgLamination = labelType === "FG" && groupName === "LAMINATION";

      const showOqcLotNo = !isWip && !isFgLamination;

      const showQrCode = !isWip;

      const qrOqcLotNo = isFgLamination ? displayLocation : realControlLot;

      // #####################################################
      //
      // 5. LOAD BOX
      //
      // CHUNK 500
      //
      // #####################################################

      const boxes = [];

      let lastBoxId = 0;

      while (true) {
        const boxChunk = await prisma.box.findMany({
          where: {
            headerId: headerIdInt,

            status: "use",

            id: {
              gt: lastBoxId,
            },
          },

          orderBy: {
            id: "asc",
          },

          take: CHUNK_SIZE,
        });

        if (boxChunk.length === 0) {
          break;
        }

        boxes.push(...boxChunk);

        lastBoxId = Number(boxChunk[boxChunk.length - 1].id);
      }

      if (boxes.length === 0) {
        return res.status(404).send({
          message: "box_not_found",
        });
      }

      // #####################################################
      //
      // 6. LOAD FRACTION MAP
      //
      // CHUNK 500
      //
      // #####################################################

      const fractionBoxIdSet = new Set();

      for (let i = 0; i < boxes.length; i += CHUNK_SIZE) {
        const boxIds = boxes
          .slice(i, i + CHUNK_SIZE)
          .map((box) => Number(box.id));

        const fractionMaps = await prisma.mapHeaderIssueFraction.findMany({
          where: {
            headerId: headerIdInt,

            status: "use",

            boxId: {
              in: boxIds,
            },
          },

          select: {
            boxId: true,
          },
        });

        for (const map of fractionMaps) {
          fractionBoxIdSet.add(Number(map.boxId));
        }
      }

      // #####################################################
      //
      // 7. GROUP BY LOT
      //
      // #####################################################

      const groupMap = new Map();

      const addRowToGroup = (box, kind) => {
        const shortLotNo = getShortLotNo(box.lotNo || "");

        const key = shortLotNo || "-";

        if (!groupMap.has(key)) {
          groupMap.set(key, {
            lotNo: shortLotNo || "-",

            dwg: String(box.dwg || "").trim(),

            dieNo: String(box.dieNo || "").trim(),

            itemNo: String(box.itemNo || "").trim(),

            itemName: String(box.itemName || "").trim(),

            fullQtyList: [],

            partialQtyList: [],
          });
        }

        const target = groupMap.get(key);

        const qty = Number(box.qty || 0);

        if (kind === "FULL") {
          target.fullQtyList.push(qty);
        } else {
          target.partialQtyList.push(qty);
        }
      };

      // =====================================================
      // ADD BOX TO GROUP
      // =====================================================

      for (const box of boxes) {
        const isFraction = fractionBoxIdSet.has(Number(box.id));

        addRowToGroup(
          box,

          isFraction ? "PARTIAL" : "FULL"
        );
      }

      // =====================================================
      // BUILD GROUPED ROW
      // =====================================================

      let groupedRows = Array.from(groupMap.values()).map((group, index) => {
        const fullQtyItems = qtyMultiplyList(group.fullQtyList);

        const partialQtyItems = qtyMultiplyList(group.partialQtyList);

        const fullTotal = group.fullQtyList.reduce(
          (sum, qty) => sum + Number(qty || 0),
          0
        );

        const partialTotal = group.partialQtyList.reduce(
          (sum, qty) => sum + Number(qty || 0),
          0
        );

        return {
          no: index + 1,

          lotNo: group.lotNo,

          dwg: group.dwg,

          dieNo: group.dieNo,

          itemNo: group.itemNo,

          itemName: group.itemName,

          fullBoxText: fullQtyItems.map((item) => item.text),

          partialBoxText: partialQtyItems.map((item) => item.text),

          totalQty: fullTotal + partialTotal,
        };
      });

      // =====================================================
      // SORT LOT
      // =====================================================

      groupedRows = groupedRows.sort((a, b) => {
        return String(a.lotNo).localeCompare(
          String(b.lotNo),

          undefined,

          {
            numeric: true,

            sensitivity: "base",
          }
        );
      });

      groupedRows = groupedRows.map((row, index) => ({
        ...row,

        no: index + 1,
      }));

      // =====================================================
      // MAIN HEADER INFO
      // =====================================================

      const firstAnyRow = groupedRows[0] || null;

      const itemNoForBarcode = firstAnyRow?.itemNo || header.itemNo || "";

      const itemName = header.itemName || firstAnyRow?.itemName || "";

      const specialCode = String(header.specialCode || "").trim();


      // =====================================================
      // ITEM BARCODE
      // =====================================================

      const topLeftBarcode = await generateBarcodeDataUrl(
        itemNoForBarcode,

        {
          scale: 3,

          height: 28,
        }
      );

      // =====================================================
      // PALLET + LABEL QR
      // =====================================================

      const idPalletLabelQrText = `${idPallet}\t${labelNo}`;

      const idPalletLabelQr = await generateQrDataUrl(
        idPalletLabelQrText,

        140
      );

      // #####################################################
      //
      // 8. GENERATE QR PER LOT
      //
      // #####################################################

      const groupedRowsWithQr = [];

      for (const row of groupedRows) {
        let stockInQrText = "";

        let issueDoQrText = "";

        let stockInQr = null;

        let issueDoQr = null;

        if (showQrCode) {
          stockInQrText = buildStockInQrText({
            oqcLotNo: qrOqcLotNo,

            dieNo: row.dieNo || "",

            lotNo: row.lotNo || "",

            totalQty: row.totalQty || 0,
          });

          issueDoQrText = buildIssueDoQrText({
            lotNo: row.lotNo || "",

            dieNo: row.dieNo || "",

            oqcLotNo: qrOqcLotNo,

            idPallet: idPallet,
          });

          stockInQr = await generateQrDataUrl(stockInQrText);

          issueDoQr = await generateQrDataUrl(issueDoQrText);
        }

        groupedRowsWithQr.push({
          ...row,

          showQrCode: showQrCode,

          stockInQrText: stockInQrText,

          issueDoQrText: issueDoQrText,

          stockInQr: stockInQr,

          issueDoQr: issueDoQr,
        });
      }

      // =====================================================
      // GRAND TOTAL
      // =====================================================

      const grandTotalQty = groupedRowsWithQr.reduce((sum, row) => {
        return sum + Number(row.totalQty || 0);
      }, 0);

      // #####################################################
      //
      // 9. 4 LOT / PAGE
      //
      // #####################################################

      const pageGroups =
        groupedRowsWithQr.length > 0
          ? chunkArray(groupedRowsWithQr, ROWS_PER_PAGE)
          : [[]];

      const allLabelPages = [];

      for (let pageIndex = 0; pageIndex < pageGroups.length; pageIndex++) {
        allLabelPages.push({
          // PALLET

          palletId: pallet.id,

          palletNoId: idPallet,

          palletDate: pallet.date,

          labelType: labelType,

          location: displayLocation,

          // HEADER

          headerId: header.id,

          labelNo: labelNo,

          // GROUP

          groupId: header.groupId,

          groupName: headerGroup?.name || "",

          // OQC

          realControlLot: realControlLot,

          documentOqcLotNo: showOqcLotNo ? realControlLot : "",

          showOqcLotNo: showOqcLotNo,

          qrOqcLotNo: qrOqcLotNo,

          showQrCode: showQrCode,

          // OTHER

          moveMentThreeMonth: header.moveMentThreeMonth,

          itemNo: itemNoForBarcode,

          itemName: itemName,

          specialCode: specialCode,

          // USER

          employeeEmpNo: printUser?.empNo || "",

          employeeName: printUser?.name || "",

          // BARCODE / QR

          topLeftBarcode: topLeftBarcode,

          idPalletLabelQr: idPalletLabelQr,

          // TOTAL

          grandTotalQty: grandTotalQty,

          // PAGE

          rows: pageGroups[pageIndex],

          pageNo: pageIndex + 1,

          totalPage: pageGroups.length,
        });
      }

      // #####################################################
      //
      // HTML HELPERS
      //
      // #####################################################

      // =====================================================
      // QTY CELL
      // =====================================================

      const renderQtyCell = (items) => {
        if (!items || !items.length) {
          return `
            <div class="cell-line">
              -
            </div>
          `;
        }

        return items
          .map((text) => {
            return `
                <div class="cell-line">
                  ${escapeHtml(text)}
                </div>
              `;
          })
          .join("");
      };

      // =====================================================
      // QR CELL
      // =====================================================

      const renderQrCell = (showQrCode, qrImage) => {
        if (!showQrCode || !qrImage) {
          return `
            <div class="no-qr">
              -
            </div>
          `;
        }

        return `
          <img
            class="qr-img"
            src="${qrImage}"
          />
        `;
      };

      // =====================================================
      // EMPTY ROW
      // =====================================================

      const renderEmptyRow = () => {
        return `
          <tr class="empty-row">
  
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
  
          </tr>
        `;
      };

      // =====================================================
      // TABLE ROWS
      // =====================================================

      const renderTableRows = (rows) => {
        const htmlRows = [];

        for (let i = 0; i < ROWS_PER_PAGE; i++) {
          const row = rows[i];

          if (!row) {
            htmlRows.push(renderEmptyRow());

            continue;
          }

          htmlRows.push(`
            <tr class="data-row">
  
              <td class="row-no">
                ${escapeHtml(row.no)}
              </td>
  
              <td class="lot-cell">
                ${escapeHtml(row.lotNo)}
              </td>
  
              <td class="box-cell">
                ${renderQtyCell(row.fullBoxText)}
              </td>
  
              <td class="box-cell">
                ${renderQtyCell(row.partialBoxText)}
              </td>
  
              <td class="total-cell">
                ${escapeHtml(formatNumber(row.totalQty))}
              </td>
  
              <td class="qr-cell">
                ${renderQrCell(row.showQrCode, row.stockInQr)}
              </td>
  
              <td class="qr-cell">
                ${renderQrCell(row.showQrCode, row.issueDoQr)}
              </td>
  
            </tr>
          `);
        }

        return htmlRows.join("");
      };

      // =====================================================
      // RENDER PAGE
      // =====================================================

      const renderPage = (pageData) => {
        const rows = pageData.rows || [];

        const firstRow = rows[0] || null;

        const dwgNo = firstRow?.dwg || "";

        const dieNo = firstRow?.dieNo || "";

        return `
          <section class="page">
  
            <div class="sheet">
  
              <div class="top-header">
  
                <div class="barcode-wrap">
  
                  <img
                    class="top-barcode"
                    src="${pageData.topLeftBarcode}"
                  />
  
                </div>
  
  
                <div class="top-center">
  
                  <div class="item-no">
                    ${escapeHtml(pageData.itemNo)}
                  </div>
  
  
                <div
                  class="item-name-line"
                  data-has-special-code="${
                    pageData.specialCode ? "true" : "false"
                  }"
                >

                  <span class="item-name-content">
                    ${escapeHtml(pageData.itemName)}${
                      pageData.specialCode
                        ? `&nbsp;&nbsp;&nbsp;${escapeHtml(pageData.specialCode)}`
                        : ""
                    }
                  </span>

                </div>
  
                </div>
  
  
                <div class="top-type">
                  ${escapeHtml(pageData.labelType)}
                </div>
  
              </div>
  
  
              <div class="highlight-row">
  
                <div class="highlight-location">
                  Loc.
                  ${escapeHtml(pageData.location)}
                </div>
  
  
                ${
                  pageData.showOqcLotNo
                    ? `
                      <div class="highlight-oqc">
                        OQC Lot No.&nbsp;
                        ${escapeHtml(pageData.documentOqcLotNo)}
                      </div>
                    `
                    : `
                      <div class="highlight-oqc-empty">
                        &nbsp;
                      </div>
                    `
                }
  
  
                <div></div>
  
              </div>
  
  
              <div class="meta-grid">
  
                <div class="meta-left">
  
                  <div class="meta-row">
  
                    <span class="label">
                      Date :
                    </span>
  
                    <span class="value">
                      ${escapeHtml(formatDateDMY(pageData.palletDate))}
                    </span>
  
                  </div>
  
  
                  <div class="meta-row employee-row">
  
                    <span class="label">
                      Employee. :
                    </span>
  
                    <span class="value employee-value">
  
                      <span>
                        ${escapeHtml(pageData.employeeEmpNo)}
                      </span>
  
                      <span>
                        ${escapeHtml(pageData.employeeName)}
                      </span>
  
                    </span>
  
                  </div>
  
  
                  <div class="meta-row remark-row">
  
                    <span class="label">
                      Remark
                    </span>
  
                    <span class="value">
                      &nbsp;
                    </span>
  
                  </div>
  
                </div>
  
  
                <div class="meta-center">
  
                  <div class="meta-row">
  
                    <span class="label">
                      Dwg.No.
                    </span>
  
                    <span class="value">
                      ${escapeHtml(dwgNo)}
                    </span>
  
                  </div>
  
  
                  <div class="meta-row">
  
                    <span class="label">
                      Die No.
                    </span>
  
                    <span class="value">
                      ${escapeHtml(dieNo)}
                    </span>
  
                  </div>
  
  
                  <div class="meta-row">
  
                    <span class="label">
                      Total Qty
                    </span>
  
                    <span class="value">
  
                      ${escapeHtml(formatNumber(pageData.grandTotalQty))}
  
                      <span class="pcs">
                        pcs
                      </span>
  
                    </span>
  
                  </div>
  
                </div>
  
  
                <div class="id-qr-block">
  
                  <img
                    class="id-qr-img"
                    src="${pageData.idPalletLabelQr}"
                  />
  
  
                  <div class="id-info">
  
                    <div>
                      ID Pallet :
                      ${escapeHtml(pageData.palletNoId)}
                    </div>
  
  
                    <div>
                      Label No :
                      ${escapeHtml(pageData.labelNo)}
                    </div>
  
  
                    ${
                      pageData.totalPage > 1
                        ? `
                          <div class="page-info">
                            Page
                            ${pageData.pageNo}
                            /
                            ${pageData.totalPage}
                          </div>
                        `
                        : ""
                    }
  
                  </div>
  
                </div>
  
              </div>
  
  
              <div class="table-area">
  
                <table class="main-table">
  
                  <thead>
  
                    <tr>
  
                      <th class="col-no">
                        No.
                      </th>
  
                      <th class="col-lot">
                        Lot No.
                      </th>
  
                      <th class="col-box">
                        Full Box
                      </th>
  
                      <th class="col-box">
                        Partial Box
                      </th>
  
                      <th class="col-total">
                        Total Qty
                      </th>
  
                      <th class="col-qr">
                        Stock in
                      </th>
  
                      <th class="col-qr">
                        Issue D/O
                      </th>
  
                    </tr>
  
                  </thead>
  
  
                  <tbody>
                    ${renderTableRows(rows)}
                  </tbody>
  
                </table>
  
              </div>
  
  
              <div class="bottom-bar">
  
                <div class="bottom-left">
  
                  Normal movement within 3 month.
  
                  &nbsp;&nbsp;&nbsp;
  
                  If over, move within :
  
                  <b>
                    ${escapeHtml(pageData.moveMentThreeMonth || "-")}
                  </b>
  
                </div>
  
  
                <div class="bottom-right">
                  QA-02-001-A0646 Rev. C
                </div>
  
              </div>
  
            </div>
  
          </section>
        `;
      };

      // =====================================================
      // RENDER ALL PAGE
      // =====================================================

      const pagesHtml = allLabelPages
        .map((pageData) => renderPage(pageData))
        .join("");

      // #####################################################
      //
      // HTML
      //
      // #####################################################

      const html = `
        <!DOCTYPE html>
  
        <html>
  
        <head>
  
          <meta charset="UTF-8" />
  
          <style>
  
            @page {
              size:
                A4 landscape;
  
              margin:
                5mm;
            }
  
  
            * {
              box-sizing:
                border-box;
            }
  
  
            html,
            body {
              margin:
                0;
  
              padding:
                0;
  
              width:
                100%;
  
              font-family:
                Arial,
                "TH Sarabun New",
                sans-serif;
  
              color:
                #111;
            }
  
  
            body {
              font-size:
                14px;
            }
  
  
            .page {
              width:
                100%;
  
              height:
                200mm;
  
              break-after:
                page;
  
              page-break-after:
                always;
            }
  
  
            .page:last-child {
              break-after:
                auto;
  
              page-break-after:
                auto;
            }
  
  
            .sheet {
              width:
                100%;
  
              height:
                200mm;
  
              border:
                2px solid #222;
  
              padding:
                8px 10px 8px;
  
              display:
                flex;
  
              flex-direction:
                column;
  
              position:
                relative;
            }
  
  
            .top-header {
              display:
                grid;
  
              grid-template-columns:
                300px
                minmax(0, 1fr)
                78px;
  
              column-gap:
                24px;
  
              align-items:
                start;
  
              min-height:
                106px;
  
              margin-bottom:
                3px;
            }
  
  
            .barcode-wrap {
              padding-top:
                5px;
            }
  
  
            .top-barcode {
              display:
                block;
  
              width:
                285px;
  
              height:
                72px;
  
              object-fit:
                fill;
            }
  
  
            .top-center {
              padding-top:
                1px;
  
              min-width:
                0;
            }
  
  
            .item-no {
              color:
                #111;
  
              font-size:
                48px;
  
              line-height:
                1;
  
              font-weight:
                900;
  
              letter-spacing:
                0.2px;
  
              white-space:
                nowrap;
  
              margin-bottom:
                13px;
            }
  
  
           .item-name-line {
              width: 100%;

              color: #111;

              font-size: 41px;
              line-height: 1.02;
              font-weight: 900;

              white-space: nowrap;

              overflow: visible;
            }

            .item-name-content {
              display: inline-block;
              white-space: nowrap;
            }

             
  
  
            .top-type {
              color:
                #111;
  
              text-align:
                right;
  
              font-size:
                36px;
  
              line-height:
                1;
  
              font-weight:
                900;
  
              padding-top:
                9px;
            }
  
  
            .highlight-row {
              display:
                grid;
  
              grid-template-columns:
                300px
                minmax(0, 1fr)
                78px;
  
              column-gap:
                24px;
  
              align-items:
                center;
  
              min-height:
                51px;
  
              margin-top:
                0;
  
              margin-bottom:
                14px;
            }
  
  
            .highlight-location,
            .highlight-oqc {
              color:
                #111;
  
              font-family:
                Arial,
                "TH Sarabun New",
                sans-serif;
  
              font-size:
                41px;
  
              line-height:
                1.02;
  
              font-weight:
                900;
  
              white-space:
                nowrap;
            }
  
  
            .highlight-oqc-empty {
              min-height:
                41px;
            }
  
  
            .meta-grid {
              display:
                grid;
  
              grid-template-columns:
                1.05fr
                0.95fr
                0.35fr
                175px;
  
              column-gap:
                18px;
  
              align-items:
                start;
  
              margin-top:
                0;
  
              margin-bottom:
                3px;
            }
  
  
            .meta-left {
              grid-column:
                1;
            }
  
  
            .meta-center {
              grid-column:
                2;
            }
  
  
            .id-qr-block {
              grid-column:
                4;
  
              display:
                flex;
  
              flex-direction:
                column;
  
              align-items:
                center;
  
              justify-content:
                flex-start;
  
              margin-top:
                0;
  
              padding-top:
                0;
            }
  
  
            .meta-row {
              display:
                grid;
  
              grid-template-columns:
                125px
                minmax(0, 1fr);
  
              column-gap:
                8px;
  
              align-items:
                baseline;
  
              min-height:
                22px;
  
              margin-bottom:
                3px;
            }
  
  
            .meta-row .label {
              color:
                #64748b;
  
              font-size:
                16px;
  
              line-height:
                1.15;
  
              font-weight:
                700;
  
              white-space:
                nowrap;
            }
  
  
            .meta-row .value {
              color:
                #111;
  
              font-size:
                16px;
  
              line-height:
                1.15;
  
              font-weight:
                800;
  
              word-break:
                break-word;
            }
  
  
            .employee-row {
              align-items:
                start;
            }
  
  
            .employee-value {
              display:
                flex;
  
              flex-direction:
                column;
  
              row-gap:
                3px;
            }
  
  
            .remark-row {
              margin-top:
                2px;
            }
  
  
            .pcs {
              margin-left:
                5px;
  
              font-size:
                14px;
            }
  
  
            .id-qr-img {
              display:
                block;
  
              width:
                68px;
  
              height:
                68px;
  
              object-fit:
                contain;
  
              margin:
                0 auto 4px;
            }
  
  
            .id-info {
              width:
                175px;
  
              font-size:
                13px;
  
              line-height:
                1.3;
  
              color:
                #111;
  
              text-align:
                center;
  
              white-space:
                nowrap;
            }
  
  
            .id-info > div {
              text-align:
                center;
  
              margin-bottom:
                2px;
            }
  
  
            .page-info {
              color:
                #64748b;
  
              font-size:
                10px;
            }
  
  
            .table-area {
              flex:
                0 0 auto;
  
              width:
                100%;
  
              margin-top:
                5px;
            }
  
  
            .main-table {
              width:
                100%;
  
              border-collapse:
                collapse;
  
              table-layout:
                fixed;
            }
  
  
            .main-table th,
            .main-table td {
              border:
                1px solid #333;
            }
  
  
            .main-table th {
              height:
                31px;
  
              padding:
                4px 6px;
  
              background:
                #f4f4f4;
  
              color:
                #111;
  
              font-size:
                15px;
  
              line-height:
                1.1;
  
              font-weight:
                500;
  
              text-align:
                center;
  
              vertical-align:
                middle;
            }
  
  
            .main-table tbody tr {
              height:
                82px;
            }
  
  
            .main-table td {
              height:
                82px;
  
              padding:
                7px;
  
              color:
                #111;
  
              font-size:
                15px;
  
              line-height:
                1.25;
  
              vertical-align:
                top;
  
              overflow-wrap:
                anywhere;
  
              word-break:
                break-word;
            }
  
  
            .col-no {
              width:
                56px;
            }
  
  
            .col-lot {
              width:
                175px;
            }
  
  
            .col-box {
              width:
                148px;
            }
  
  
            .col-total {
              width:
                148px;
            }
  
  
            .col-qr {
              width:
                145px;
            }
  
  
            .row-no {
              text-align:
                center;
            }
  
  
            .main-table td.lot-cell {
              text-align: left;

              font-size: 22px;

              font-weight: 900;

              line-height: 1.15;
            }
  
  
            .box-cell {
              text-align:
                left;
            }
  
  
            .total-cell {
              text-align:
                right;
  
              font-weight:
                500;
            }
  
  
            .cell-line {
              line-height:
                1.35;
  
              margin-bottom:
                3px;
            }
  
  
            .qr-cell {
              text-align:
                center;
  
              vertical-align:
                middle !important;
  
              padding:
                4px !important;
            }
  
  
            .qr-img {
              display:
                inline-block;
  
              width:
                72px;
  
              height:
                72px;
  
              object-fit:
                contain;
            }
  
  
            .no-qr {
              height:
                72px;
  
              display:
                flex;
  
              align-items:
                center;
  
              justify-content:
                center;
  
              color:
                #64748b;
  
              font-size:
                22px;
  
              font-weight:
                700;
            }
  
  
            .empty-row td {
              height:
                82px;
  
              background:
                #fff;
            }
  
  
            .bottom-bar {
              flex:
                0 0 auto;
  
              min-height:
                35px;
  
              margin-top:
                auto;
  
              padding:
                7px 2px 0;
  
              display:
                grid;
  
              grid-template-columns:
                minmax(0, 82%)
                minmax(0, 18%);
  
              column-gap:
                6px;
  
              align-items:
                end;
            }
  
  
            .bottom-left {
              color:
                #64748b;
  
              font-size:
                25px;
  
              line-height:
                1.05;
  
              font-weight:
                400;
  
              white-space:
                nowrap;
            }
  
  
            .bottom-left b {
              color:
                #111;
  
              font-weight:
                900;
            }
  
  
            .bottom-right {
              color:
                #111;
  
              font-size:
                14px;
  
              line-height:
                1.1;
  
              font-weight:
                800;
  
              white-space:
                nowrap;
  
              text-align:
                right;
            }
  
          </style>
  
        </head>
  
  
        <body>
  
          ${pagesHtml}
  
        </body>
  
        </html>
      `;

      // #####################################################
      //
      // 10. PUPPETEER
      //
      // #####################################################

      browser = await puppeteer.launch({
        headless: true,

        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });

      const page = await browser.newPage();

      await page.setContent(html, {
        waitUntil: "networkidle0",
      });

      // =====================================================
      // WAIT FONT + IMAGE
      // =====================================================

      await page.evaluate(async () => {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }

        const images = Array.from(document.images);

        await Promise.all(
          images.map((img) => {
            if (img.complete) {
              return Promise.resolve();
            }

            return new Promise((resolve) => {
              img.onload = resolve;

              img.onerror = resolve;
            });
          })
        );
      });


      await page.evaluate(() => {
        const rows =
          document.querySelectorAll(
            ".item-name-line"
          );
      
        rows.forEach((row) => {
          const el = row;
      
          const content =
            el.querySelector(
              ".item-name-content"
            );
      
          const sheet =
            el.closest(".sheet");
      
          if (!content || !sheet) {
            return;
          }
      
          const defaultFontSize = 41;
          const minFontSize = 22;
      
          // ทุก Header เริ่มที่ขนาดเดิม 41px เสมอ
          el.style.fontSize =
            `${defaultFontSize}px`;
      
          const hasSpecialCode =
            el.dataset.hasSpecialCode ===
            "true";
      
          // ===============================
          // ไม่มี Special Code
          // ห้ามย่อเด็ดขาด
          // ===============================
          if (!hasSpecialCode) {
            return;
          }
      
          // ===============================
          // มี Special Code เท่านั้น
          // ถึงจะตรวจว่าล้นกรอบหรือไม่
          // ===============================
          const sheetRect =
            sheet.getBoundingClientRect();
      
          const rightLimit =
            sheetRect.right;
      
          let contentRect =
            content.getBoundingClientRect();
      
          // ยังไม่เลยเส้นขอบจริง
          // ใช้ 41px เหมือนเดิม
          if (
            contentRect.right <=
            rightLimit
          ) {
            return;
          }
      
          // เลยเส้นจริงแล้ว
          // ค่อยลดขนาด font
          let fontSize =
            defaultFontSize;
      
          while (
            contentRect.right >
              rightLimit &&
            fontSize >
              minFontSize
          ) {
            fontSize -= 1;
      
            el.style.fontSize =
              `${fontSize}px`;
      
            contentRect =
              content.getBoundingClientRect();
          }
        });
      });

      // =====================================================
      // PDF
      // =====================================================

      const pdfBuffer = await page.pdf({
        format: "A4",

        landscape: true,

        printBackground: true,

        preferCSSPageSize: true,

        margin: {
          top: "5mm",

          right: "5mm",

          bottom: "5mm",

          left: "5mm",
        },
      });

      // =====================================================
      // FILE NAME
      // =====================================================

      const safePalletNo = String(pallet.palletNoId || pallet.id).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
      );

      const safeLabelNo = String(header.labelNo || header.id).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
      );

      // =====================================================
      // RESPONSE
      // =====================================================

      res.setHeader("Content-Type", "application/pdf");

      res.setHeader(
        "Content-Disposition",
        `inline; filename="Pallet_${safePalletNo}_Label_${safeLabelNo}.pdf"`
      );

      return res.send(pdfBuffer);
    } catch (error) {
      console.error("printLabelInPallet error:", {
        palletId: req.body?.palletId,

        headerId: req.body?.headerId,

        message: error?.message,

        stack: error?.stack,
      });

      return res.status(500).send({
        error: error?.message || "Cannot generate Label PDF",
      });
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  },

  savePallet: async (req, res) => {
    try {
      const { userId, palletTempId } = req.body;

      // =====================================================
      // CONFIG
      // =====================================================

      const CHUNK_SIZE = 500;

      // =====================================================
      // VALIDATE REQUIRED
      // =====================================================

      if (userId == null || palletTempId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const userIdInt = Number(userId);

      const palletTempIdInt = Number(palletTempId);

      if (!Number.isInteger(userIdInt) || userIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_userId",
        });
      }

      if (!Number.isInteger(palletTempIdInt) || palletTempIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletTempId",
        });
      }

      // =====================================================
      // CHECK PALLET TEMP
      // =====================================================

      const checkPalletTemp = await prisma.palletTemp.findFirst({
        where: {
          id: palletTempIdInt,

          status: "use",
        },
      });

      if (!checkPalletTemp) {
        return res.status(404).send({
          message: "pallet_temp_not_found",
        });
      }

      // =====================================================
      // TRANSACTION
      //
      // TEMP -> REAL
      // แล้วค่อย DELETE TEMP
      //
      // ถ้าพังตรงไหน
      // Rollback ทั้งหมด
      // =====================================================

      const result = await prisma.$transaction(
        async (tx) => {
          // #################################################
          //
          // PHASE 1
          // TEMP -> REAL
          //
          // #################################################

          // =================================================
          // 1. GET PALLET TEMP
          // =================================================

          const palletTemp = await tx.palletTemp.findUnique({
            where: {
              id: palletTempIdInt,
            },
          });

          if (!palletTemp) {
            throw new Error("pallet_temp_not_found");
          }

          // #################################################
          //
          // CHECK STORAGE AREA
          //
          // #################################################

          // =================================================
          // 1.1 GET MAP AREA RACK
          //
          // ต้องรู้ทั้ง Rack Name และ Area Name
          // เพื่อเช็คกรณีพิเศษ Pending
          // =================================================

          const mapAreaRack = await tx.mapAreaRack.findUnique({
            where: {
              id: Number(palletTemp.mapAreaRackId),
            },

            include: {
              Rack: true,

              Area: true,
            },
          });

          if (!mapAreaRack) {
            throw new Error("map_area_rack_not_found");
          }

          // =================================================
          // 1.2 CHECK PENDING EXCEPTION
          //
          // ยกเว้นเฉพาะ:
          //
          // Rack.name = Pending
          // AND
          // Area.name = Pending
          //
          // ถ้าใช่ สามารถมีหลาย Pallet ใน Location เดียวกันได้
          // =================================================

          const rackName = String(mapAreaRack?.Rack?.name || "")
            .trim()
            .toUpperCase();

          const areaName = String(mapAreaRack?.Area?.name || "")
            .trim()
            .toUpperCase();

          const isPendingLocation =
            rackName === "PENDING" && areaName === "PENDING";

          // =================================================
          // 1.3 CHECK AREA OCCUPIED
          //
          // PENDING = EXCEPTION
          //
          // ถ้าเป็น Pending:
          // - ไม่ต้อง Check Occupied
          // - มี Pallet กี่ตัวก็สามารถใส่เพิ่มได้
          //
          // NORMAL LOCATION:
          //
          // closedState = "closed"
          // = Pallet ออกจาก Location ไปแล้ว
          // = ไม่นับว่า Occupied
          //
          // closedState = null
          // หรือค่าอื่นที่ไม่ใช่ "closed"
          // = Pallet ยัง Active
          // = Location ถูกใช้งานอยู่
          // =================================================

          if (!isPendingLocation) {
            const occupiedPallet = await tx.pallet.findFirst({
              where: {
                mapAreaRackId: Number(palletTemp.mapAreaRackId),

                status: "use",

                // ===========================================
                // ACTIVE PALLET ONLY
                //
                // closedState = "closed"
                // จะไม่ถูก Query มา
                // ===========================================

                OR: [
                  {
                    closedState: null,
                  },

                  {
                    closedState: {
                      not: "closed",
                    },
                  },
                ],
              },

              // =============================================
              // ถ้ามีหลาย Record
              // ยึด Pallet ล่าสุดก่อน
              // =============================================

              orderBy: {
                id: "desc",
              },

              select: {
                id: true,

                palletNoId: true,

                mapAreaRackId: true,

                closedState: true,

                status: true,
              },
            });

            // =================================================
            // เจอ Active Pallet
            // = Location ยังถูกใช้งาน
            // =================================================

            if (occupiedPallet) {
              const error = new Error("area_already_occupied");

              error.data = {
                mapAreaRackId: Number(palletTemp.mapAreaRackId),

                rackName: mapAreaRack?.Rack?.name || "",

                areaName: mapAreaRack?.Area?.name || "",

                palletId: occupiedPallet.id,

                palletNoId: occupiedPallet.palletNoId,

                closedState: occupiedPallet.closedState,
              };

              throw error;
            }
          }

          // =================================================
          // 2. CURRENT THAILAND DATE
          // =================================================

          const thailandNow = new Date(Date.now() + 7 * 60 * 60 * 1000);

          const year = thailandNow.getUTCFullYear();

          const month = thailandNow.getUTCMonth() + 1;

          const day = thailandNow.getUTCDate();

          // -------------------------------------------------
          // YEAR
          //
          // 2026 -> 26
          // -------------------------------------------------

          const yearCode = String(year).slice(-2);

          // -------------------------------------------------
          // MONTH
          //
          // 1 - 9 = 1 - 9
          // 10    = X
          // 11    = Y
          // 12    = Z
          // -------------------------------------------------

          let monthCode = "";

          if (month === 10) {
            monthCode = "X";
          } else if (month === 11) {
            monthCode = "Y";
          } else if (month === 12) {
            monthCode = "Z";
          } else {
            monthCode = String(month);
          }

          // -------------------------------------------------
          // DAY
          //
          // 1 -> 01
          // -------------------------------------------------

          const dayCode = String(day).padStart(2, "0");

          // -------------------------------------------------
          // DAILY PREFIX
          // -------------------------------------------------

          const dailyPrefix = `${yearCode}${monthCode}${dayCode}`;

          // #################################################
          //
          // PALLET NO
          //
          // #################################################

          // =================================================
          // 3. FIND LAST PALLET NO OF TODAY
          // =================================================

          const lastPallet = await tx.pallet.findFirst({
            where: {
              palletNoId: {
                startsWith: dailyPrefix,
              },
            },

            orderBy: {
              palletNoId: "desc",
            },

            select: {
              palletNoId: true,
            },
          });

          // =================================================
          // 4. PALLET RUNNING
          // =================================================

          let nextPalletRunning = 1;

          if (lastPallet?.palletNoId) {
            const lastRunningText = lastPallet.palletNoId.slice(-3);

            const lastRunning = Number(lastRunningText);

            if (Number.isInteger(lastRunning) && lastRunning > 0) {
              nextPalletRunning = lastRunning + 1;
            }
          }

          if (nextPalletRunning > 999) {
            throw new Error("pallet_daily_running_over_999");
          }

          const palletRunningCode = String(nextPalletRunning).padStart(3, "0");

          const palletNoId = `${dailyPrefix}${palletRunningCode}`;

          // =================================================
          // 5. CREATE PALLET REAL
          // =================================================

          const newPallet = await tx.pallet.create({
            data: {
              palletNoId: palletNoId,

              date: palletTemp.date,

              shift: palletTemp.shift,

              mapAreaRackId: palletTemp.mapAreaRackId,

              labelType: palletTemp.labelType,

              // User ที่กด Issue Pallet
              userId: userIdInt,

              // ยังไม่ Complete
              closedState: null,
            },
          });

          // #################################################
          //
          // PREPARE HEADER LABEL NO
          //
          // #################################################

          // =================================================
          // 6. FIND LAST HEADER LABEL NO OF TODAY
          // =================================================

          const lastHeaderLabel = await tx.headerIssue.findFirst({
            where: {
              labelNo: {
                startsWith: dailyPrefix,
              },
            },

            orderBy: {
              labelNo: "desc",
            },

            select: {
              labelNo: true,
            },
          });

          // =================================================
          // 7. HEADER LABEL RUNNING
          // =================================================

          let nextLabelRunning = 1;

          if (lastHeaderLabel?.labelNo) {
            const lastLabelRunningText = lastHeaderLabel.labelNo.slice(-3);

            const lastLabelRunning = Number(lastLabelRunningText);

            if (Number.isInteger(lastLabelRunning) && lastLabelRunning > 0) {
              nextLabelRunning = lastLabelRunning + 1;
            }
          }

          // =================================================
          // SUMMARY
          // =================================================

          let createdHeaderCount = 0;

          let createdBoxCount = 0;

          let createdFractionMapCount = 0;

          // LOC CREATE PALLET COUNT
          let createdLocCreatePalletCount = 0;

          const allHeaderTempIds = [];

          const createdLabelNos = [];

          // =================================================
          // 8. HEADER TEMP
          //
          // อ่านทีละ 500
          // =================================================

          let lastHeaderTempId = 0;

          while (true) {
            // ===============================================
            // HEADER CHUNK
            // ===============================================

            const headerTempChunk = await tx.headerIssueTemp.findMany({
              where: {
                palletTempId: palletTempIdInt,

                id: {
                  gt: lastHeaderTempId,
                },
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,
            });

            if (headerTempChunk.length === 0) {
              break;
            }

            // ===============================================
            // PROCESS HEADER ทีละตัว
            // ===============================================

            for (const headerTemp of headerTempChunk) {
              const headerTempId = Number(headerTemp.id);

              allHeaderTempIds.push(headerTempId);

              // =============================================
              // 8.1 GET FRACTION QTY
              // =============================================

              const fractionAggregate =
                await tx.headerIssueTempFraction.aggregate({
                  where: {
                    headerId: headerTempId,
                  },

                  _sum: {
                    qtyBox: true,
                  },
                });

              const fractionQty = Number(fractionAggregate?._sum?.qtyBox || 0);

              // =============================================
              // 8.2 GENERATE LABEL NO
              // =============================================

              if (nextLabelRunning > 999) {
                throw new Error("label_daily_running_over_999");
              }

              const labelRunningCode = String(nextLabelRunning).padStart(
                3,
                "0"
              );

              const labelNo = `${dailyPrefix}${labelRunningCode}`;

              // =============================================
              // 8.3 CREATE HEADER ISSUE REAL
              // =============================================

              const newHeader = await tx.headerIssue.create({
                data: {
                  palletId: newPallet.id,

                  labelNo: labelNo,

                  itemNo: headerTemp.itemNo,

                  itemName: headerTemp.itemName,

                  normalQty: Number(headerTemp.normalQty || 0),

                  fractionQty: fractionQty,

                  groupId: headerTemp.groupId,

                  controlLot: String(headerTemp.controlLot || "").trim(),

                  moveMentThreeMonth: headerTemp.moveMentThreeMonth,

                  userId: headerTemp.userId,

                  specialCode: String(headerTemp.specialCode || "").trim(),
                    
                  status: headerTemp.status || "use",
                },
              });

              createdHeaderCount++;

              createdLabelNos.push(labelNo);

              nextLabelRunning++;

              // =============================================
              // 8.4 BOX ISSUE TEMP
              //
              // อ่านทีละ 500 ต่อ Header
              // =============================================

              let lastBoxTempId = 0;

              while (true) {
                const boxTempChunk = await tx.boxIssueTemp.findMany({
                  where: {
                    headerId: headerTempId,

                    id: {
                      gt: lastBoxTempId,
                    },
                  },

                  orderBy: {
                    id: "asc",
                  },

                  take: CHUNK_SIZE,
                });

                if (boxTempChunk.length === 0) {
                  break;
                }

                // ===========================================
                // GET BOX TEMP IDS
                // ===========================================

                const boxTempIds = boxTempChunk.map((box) => Number(box.id));

                // ===========================================
                // GET FRACTION MAP
                // ===========================================

                const tempFractionMaps =
                  await tx.mapHeaderIssueTempFraction.findMany({
                    where: {
                      headerId: headerTempId,

                      boxId: {
                        in: boxTempIds,
                      },
                    },

                    select: {
                      id: true,

                      boxId: true,

                      status: true,
                    },
                  });

                // ===========================================
                // MAP FRACTION BOX
                // ===========================================

                const fractionMapByBoxId = new Map();

                for (const fractionMap of tempFractionMaps) {
                  const boxId = Number(fractionMap.boxId);

                  if (!fractionMapByBoxId.has(boxId)) {
                    fractionMapByBoxId.set(boxId, fractionMap);
                  }
                }

                // ===========================================
                // LOOP BOX TEMP
                // ===========================================

                for (const boxTemp of boxTempChunk) {
                  const boxTempId = Number(boxTemp.id);

                  // -----------------------------------------
                  // CREATE BOX REAL
                  // -----------------------------------------

                  const newBox = await tx.box.create({
                    data: {
                      headerId: newHeader.id,

                      headerClosedId: null,

                      itemNo: boxTemp.itemNo,

                      itemName: boxTemp.itemName,

                      wosNo: boxTemp.wosNo,

                      dwg: boxTemp.dwg,

                      dieNo: boxTemp.dieNo,

                      lotNo: boxTemp.lotNo,

                      qty: boxTemp.qty,

                      status: boxTemp.status || "use",
                    },
                  });

                  createdBoxCount++;

                  // =========================================
                  // CHECK BOX FRACTION
                  // =========================================

                  const tempFractionMap = fractionMapByBoxId.get(boxTempId);

                  if (tempFractionMap) {
                    await tx.mapHeaderIssueFraction.create({
                      data: {
                        headerId: newHeader.id,

                        boxId: newBox.id,

                        status: tempFractionMap.status || "use",
                      },
                    });

                    createdFractionMapCount++;
                  }
                }

                lastBoxTempId = Number(
                  boxTempChunk[boxTempChunk.length - 1].id
                );
              }
            }

            lastHeaderTempId = Number(
              headerTempChunk[headerTempChunk.length - 1].id
            );
          }

          // #################################################
          //
          // PHASE 1.5
          // CREATE LOC CREATE PALLET
          //
          // หลังจากสร้าง Pallet + HeaderIssue ครบแล้ว
          // ให้ Record Header ทุกตัวของ Pallet นี้
          //
          // #################################################

          // =====================================================
          // 8.5 FIND HEADER ISSUE BY NEW PALLET
          //
          // Query HeaderIssue ของ Pallet ที่เพิ่งสร้าง
          // อ่านทีละ 500
          // =====================================================

          let lastRealHeaderId = 0;

          let realHeaderCount = 0;

          while (true) {
            const headerChunk = await tx.headerIssue.findMany({
              where: {
                palletId: Number(newPallet.id),

                id: {
                  gt: lastRealHeaderId,
                },
              },

              select: {
                id: true,
                palletId: true,
                userId: true,
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,
            });

            // ===================================================
            // ไม่มี Header เหลือแล้ว
            // ===================================================

            if (headerChunk.length === 0) {
              break;
            }

            realHeaderCount += headerChunk.length;

            // ===================================================
            // BUILD LOC DATA
            //
            // IMPORTANT:
            // userId ใช้คนที่กดสร้าง Pallet
            // ไม่ใช่ userId ของ Header
            // ===================================================

            const locCreatePalletData = headerChunk.map((header) => ({
              palletId: Number(newPallet.id),

              headId: Number(header.id),

              userId: userIdInt,
            }));

            // ===================================================
            // CREATE LOC CREATE PALLET
            // ===================================================

            const createdLoc = await tx.locCreatePallet.createMany({
              data: locCreatePalletData,
            });

            createdLocCreatePalletCount += createdLoc.count;

            // ===================================================
            // NEXT CHUNK
            // ===================================================

            lastRealHeaderId = Number(headerChunk[headerChunk.length - 1].id);
          }

          // =====================================================
          // VERIFY HEADER COUNT
          //
          // HeaderIssue ใน Pallet มีกี่ตัว
          // LocCreatePallet ต้องมีเท่านั้น
          // =====================================================

          if (realHeaderCount !== createdLocCreatePalletCount) {
            const error = new Error("loc_create_pallet_incomplete");

            error.data = {
              palletId: Number(newPallet.id),

              headerCount: realHeaderCount,

              locCreatedCount: createdLocCreatePalletCount,
            };

            throw error;
          }

          // =====================================================
          // VERIFY AGAIN FROM DATABASE
          // =====================================================

          const verifyLocCount = await tx.locCreatePallet.count({
            where: {
              palletId: Number(newPallet.id),

              userId: userIdInt,
            },
          });

          if (verifyLocCount !== realHeaderCount) {
            const error = new Error("loc_create_pallet_verify_failed");

            error.data = {
              palletId: Number(newPallet.id),

              headerCount: realHeaderCount,

              locCount: verifyLocCount,
            };

            throw error;
          }

          // #################################################
          //
          // PHASE 2
          // DELETE TEMP
          //
          // CHILD -> PARENT
          //
          // #################################################

          let deletedTempMapCount = 0;

          let deletedTempFractionCount = 0;

          let deletedTempBoxCount = 0;

          let deletedTempHeaderCount = 0;

          // =================================================
          // 9. DELETE TEMP CHILD TABLE
          // =================================================

          for (let i = 0; i < allHeaderTempIds.length; i += CHUNK_SIZE) {
            const headerIdChunk = allHeaderTempIds.slice(i, i + CHUNK_SIZE);

            // ===============================================
            // 9.1 DELETE MAP FRACTION TEMP
            // ===============================================

            const deletedMaps = await tx.mapHeaderIssueTempFraction.deleteMany({
              where: {
                headerId: {
                  in: headerIdChunk,
                },
              },
            });

            deletedTempMapCount += deletedMaps.count;

            // ===============================================
            // 9.2 DELETE HEADER FRACTION TEMP
            // ===============================================

            const deletedFractions =
              await tx.headerIssueTempFraction.deleteMany({
                where: {
                  headerId: {
                    in: headerIdChunk,
                  },
                },
              });

            deletedTempFractionCount += deletedFractions.count;

            // ===============================================
            // 9.3 DELETE BOX TEMP
            // ===============================================

            const deletedBoxes = await tx.boxIssueTemp.deleteMany({
              where: {
                headerId: {
                  in: headerIdChunk,
                },
              },
            });

            deletedTempBoxCount += deletedBoxes.count;

            // ===============================================
            // 9.4 DELETE HEADER TEMP
            // ===============================================

            const deletedHeaders = await tx.headerIssueTemp.deleteMany({
              where: {
                id: {
                  in: headerIdChunk,
                },

                palletTempId: palletTempIdInt,
              },
            });

            deletedTempHeaderCount += deletedHeaders.count;
          }

          // =================================================
          // 9.5 DELETE PALLET TEMP
          // =================================================

          const deletedPalletTemp = await tx.palletTemp.delete({
            where: {
              id: palletTempIdInt,
            },
          });

          // =================================================
          // RESULT
          // =================================================

          return {
            // REAL PALLET

            palletTempId: palletTempIdInt,

            palletId: newPallet.id,

            palletNoId: newPallet.palletNoId,

            date: newPallet.date,

            shift: newPallet.shift,

            labelType: newPallet.labelType,

            mapAreaRackId: newPallet.mapAreaRackId,

            closedState: newPallet.closedState,

            // LOCATION

            rackName: mapAreaRack?.Rack?.name || "",

            areaName: mapAreaRack?.Area?.name || "",

            isPendingLocation: isPendingLocation,

            // LABEL

            createdLabelNos: createdLabelNos,

            firstLabelNo:
              createdLabelNos.length > 0 ? createdLabelNos[0] : null,

            lastLabelNo:
              createdLabelNos.length > 0
                ? createdLabelNos[createdLabelNos.length - 1]
                : null,

            // CREATE COUNT

            createdHeaderCount: createdHeaderCount,

            createdBoxCount: createdBoxCount,

            createdFractionMapCount: createdFractionMapCount,

            // LOC CREATE PALLET
            createdLocCreatePalletCount: createdLocCreatePalletCount,

            locCreatePalletVerified:
              createdLocCreatePalletCount === createdHeaderCount,

            // DELETE TEMP COUNT

            deletedTempMapCount: deletedTempMapCount,

            deletedTempFractionCount: deletedTempFractionCount,

            deletedTempBoxCount: deletedTempBoxCount,

            deletedTempHeaderCount: deletedTempHeaderCount,

            deletedPalletTempId: deletedPalletTemp.id,
          };
        },

        // ===================================================
        // SQL SERVER
        // ===================================================

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      // ✅ ส่งสัญญาณไปให้ทุก client รู้ว่ามีการเปลี่ยนแปลง
      if (global.io) {
        global.io.emit("palletLabel:changed", {
          type: "palletLabelChange",
          ...result,
        });
      }

      // =====================================================
      // SUCCESS
      // =====================================================

      return res.send({
        message: "save_pallet_success",

        data: result,
      });
    } catch (e) {
      console.error("SAVE PALLET ERROR:", e);

      // =====================================================
      // AREA ALREADY OCCUPIED
      // =====================================================

      if (e.message === "area_already_occupied") {
        return res.status(400).send({
          message: "area_already_occupied",

          displayMessage:
            "ไม่สามารถบันทึก Pallet ได้ เนื่องจาก Location นี้มี Pallet ใช้งานอยู่แล้ว",

          data: e.data || null,
        });
      }

      // =====================================================
      // MAP AREA RACK NOT FOUND
      // =====================================================

      if (e.message === "map_area_rack_not_found") {
        return res.status(404).send({
          message: "map_area_rack_not_found",
        });
      }

      // =====================================================
      // PALLET TEMP NOT FOUND
      // =====================================================

      if (e.message === "pallet_temp_not_found") {
        return res.status(404).send({
          message: "pallet_temp_not_found",
        });
      }

      // =====================================================
      // PALLET RUNNING > 999
      // =====================================================

      if (e.message === "pallet_daily_running_over_999") {
        return res.status(400).send({
          message: "pallet_daily_running_over_999",
        });
      }

      // =====================================================
      // LABEL RUNNING > 999
      // =====================================================

      if (e.message === "label_daily_running_over_999") {
        return res.status(400).send({
          message: "label_daily_running_over_999",
        });
      }

      // =====================================================
      // PRISMA UNIQUE
      // =====================================================

      if (e.code === "P2002") {
        const target = String(e?.meta?.target || "");

        if (target.toLowerCase().includes("labelno")) {
          return res.status(409).send({
            message: "label_no_already_exists",
          });
        }

        return res.status(409).send({
          message: "pallet_no_already_exists",
        });
      }

      // =====================================================
      // LOC CREATE PALLET INCOMPLETE
      // =====================================================

      if (e.message === "loc_create_pallet_incomplete") {
        return res.status(500).send({
          message: "loc_create_pallet_incomplete",

          displayMessage: "สร้างประวัติ Create Pallet ไม่ครบทุก Header",

          data: e.data || null,
        });
      }

      // =====================================================
      // LOC CREATE PALLET VERIFY FAILED
      // =====================================================

      if (e.message === "loc_create_pallet_verify_failed") {
        return res.status(500).send({
          message: "loc_create_pallet_verify_failed",

          displayMessage:
            "ตรวจสอบประวัติ Create Pallet แล้วจำนวน Header ไม่ตรงกัน",

          data: e.data || null,
        });
      }

      // =====================================================
      // OTHER ERROR
      // =====================================================

      return res.status(500).send({
        error: e.message,
      });
    }
  },

  listPallet: async (req, res) => {
    try {
      // =====================================================
      // CONFIG
      // =====================================================

      const CHUNK_SIZE = 500;

      // =====================================================
      // HELPER
      // แบ่ง Array ทีละ 500
      // =====================================================

      const chunkArray = (array, size = CHUNK_SIZE) => {
        const result = [];

        for (let i = 0; i < array.length; i += size) {
          result.push(array.slice(i, i + size));
        }

        return result;
      };

      // =====================================================
      // 1. FETCH PALLET ALL
      // ใช้ Cursor ID ทีละ 500
      // =====================================================

      const pallets = [];

      let lastPalletId = 0;

      while (true) {
        const rows = await prisma.pallet.findMany({
          where: {
            id: {
              gt: lastPalletId,
            },

            status: "use",

            // =================================================
            // CLOSED PALLET
            //
            // ถ้า closedState = "closed"
            // ถือว่า Pallet นี้ไม่ Active แล้ว
            // ไม่ต้องเอามาใน List
            // =================================================

            OR: [
              {
                closedState: null,
              },

              {
                closedState: {
                  not: "closed",
                },
              },
            ],
          },

          orderBy: {
            id: "asc",
          },

          take: CHUNK_SIZE,
        });

        if (rows.length === 0) {
          break;
        }

        pallets.push(...rows);

        lastPalletId = Number(rows[rows.length - 1].id);
      }

      // =====================================================
      // ไม่มี PALLET
      // =====================================================

      if (pallets.length === 0) {
        return res.send({
          message: "fetch_pallet_success",

          summary: {
            totalPallet: 0,

            totalHeader: 0,

            totalBox: 0,

            normalBox: 0,

            fractionBox: 0,

            totalQty: 0,
          },

          results: [],
        });
      }

      // =====================================================
      // 2. FETCH HEADER ISSUE
      //
      // แบ่ง palletId ทีละ 500
      // และในแต่ละชุดดึง Header ทีละ 500
      // =====================================================

      const palletIds = pallets.map((row) => Number(row.id));

      const headers = [];

      const palletIdChunks = chunkArray(palletIds);

      for (const palletIdChunk of palletIdChunks) {
        let lastHeaderId = 0;

        while (true) {
          const rows = await prisma.headerIssue.findMany({
            where: {
              palletId: {
                in: palletIdChunk,
              },

              id: {
                gt: lastHeaderId,
              },
            },

            orderBy: {
              id: "asc",
            },

            take: CHUNK_SIZE,
          });

          if (rows.length === 0) {
            break;
          }

          headers.push(...rows);

          lastHeaderId = Number(rows[rows.length - 1].id);
        }
      }

      // =====================================================
      // 3. FETCH BOX
      // Header ID ทีละ 500
      // Box result ทีละ 500
      // =====================================================

      const boxes = [];

      const headerIds = headers.map((row) => Number(row.id));

      const headerIdChunks = chunkArray(headerIds);

      for (const headerIdChunk of headerIdChunks) {
        let lastBoxId = 0;

        while (true) {
          const rows = await prisma.box.findMany({
            where: {
              headerId: {
                in: headerIdChunk,
              },

              id: {
                gt: lastBoxId,
              },
            },

            orderBy: {
              id: "asc",
            },

            take: CHUNK_SIZE,
          });

          if (rows.length === 0) {
            break;
          }

          boxes.push(...rows);

          lastBoxId = Number(rows[rows.length - 1].id);
        }
      }

      // =====================================================
      // 4. FETCH MAP FRACTION
      //
      // ใช้ Box ID
      // เพื่อเช็คว่า Box ไหนเป็น Box เศษ
      // =====================================================

      const fractionMaps = [];

      const boxIds = boxes.map((row) => Number(row.id));

      const boxIdChunks = chunkArray(boxIds);

      for (const boxIdChunk of boxIdChunks) {
        let lastMapId = 0;

        while (true) {
          const rows = await prisma.mapHeaderIssueFraction.findMany({
            where: {
              boxId: {
                in: boxIdChunk,
              },

              id: {
                gt: lastMapId,
              },
            },

            orderBy: {
              id: "asc",
            },

            take: CHUNK_SIZE,
          });

          if (rows.length === 0) {
            break;
          }

          fractionMaps.push(...rows);

          lastMapId = Number(rows[rows.length - 1].id);
        }
      }

      // =====================================================
      // 5. FRACTION BOX SET
      //
      // Set ทำให้ check เร็วกว่า find() ทีละ Box
      // =====================================================

      const fractionBoxIdSet = new Set(
        fractionMaps.map((row) => Number(row.boxId))
      );

      // =====================================================
      // 6. GROUP BOX BY HEADER
      // =====================================================

      const boxByHeaderId = new Map();

      for (const box of boxes) {
        const headerId = Number(box.headerId);

        if (!boxByHeaderId.has(headerId)) {
          boxByHeaderId.set(headerId, []);
        }

        const isFraction = fractionBoxIdSet.has(Number(box.id));

        boxByHeaderId.get(headerId).push({
          id: Number(box.id),

          headerId: headerId,

          headerClosedId:
            box.headerClosedId == null ? null : Number(box.headerClosedId),

          itemNo: box.itemNo,

          itemName: box.itemName,

          wosNo: box.wosNo,

          dwg: box.dwg,

          dieNo: box.dieNo,

          lotNo: box.lotNo,

          qty: Number(box.qty || 0),

          timeStmp: box.timeStmp,

          status: box.status,

          // ===============================================
          // BOX FRACTION FLAG
          // ===============================================

          isFraction: isFraction,

          boxType: isFraction ? "FRACTION" : "NORMAL",
        });
      }

      // =====================================================
      // 7. SORT BOX
      //
      // NORMAL ก่อน
      // FRACTION ไว้ล่างสุด
      // =====================================================

      for (const [headerId, headerBoxes] of boxByHeaderId.entries()) {
        headerBoxes.sort((a, b) => {
          // NORMAL = 0
          // FRACTION = 1

          const typeA = a.isFraction ? 1 : 0;

          const typeB = b.isFraction ? 1 : 0;

          if (typeA !== typeB) {
            return typeA - typeB;
          }

          return Number(a.id) - Number(b.id);
        });

        boxByHeaderId.set(headerId, headerBoxes);
      }

      // =====================================================
      // 8. GROUP HEADER BY PALLET
      // =====================================================

      const headerByPalletId = new Map();

      for (const header of headers) {
        const palletId = Number(header.palletId);

        const headerBoxes = boxByHeaderId.get(Number(header.id)) || [];

        const normalBoxes = headerBoxes.filter((box) => !box.isFraction);

        const fractionBoxes = headerBoxes.filter((box) => box.isFraction);

        const totalQty = headerBoxes.reduce(
          (sum, box) => sum + Number(box.qty || 0),
          0
        );

        const headerData = {
          id: Number(header.id),

          palletId: palletId,

          itemNo: header.itemNo,

          itemName: header.itemName,

          normalQty: Number(header.normalQty || 0),

          fractionQty: Number(header.fractionQty || 0),

          groupId: Number(header.groupId),

          controlLot: header.controlLot,

          moveMentThreeMonth: header.moveMentThreeMonth,

          userId: Number(header.userId),

          timeStmp: header.timeStmp,

          status: header.status,

          // ===============================================
          // SUMMARY HEADER
          // ===============================================

          totalBox: headerBoxes.length,

          normalBox: normalBoxes.length,

          fractionBox: fractionBoxes.length,

          totalQty: totalQty,

          // ===============================================
          // BOX
          // ===============================================

          boxes: headerBoxes,
        };

        if (!headerByPalletId.has(palletId)) {
          headerByPalletId.set(palletId, []);
        }

        headerByPalletId.get(palletId).push(headerData);
      }

      // =====================================================
      // 9. BUILD FINAL PALLET RESULT
      // =====================================================

      const results = pallets.map((pallet) => {
        const palletHeaders = headerByPalletId.get(Number(pallet.id)) || [];

        // Header ID asc
        palletHeaders.sort((a, b) => Number(a.id) - Number(b.id));

        const totalBox = palletHeaders.reduce(
          (sum, header) => sum + Number(header.totalBox || 0),
          0
        );

        const normalBox = palletHeaders.reduce(
          (sum, header) => sum + Number(header.normalBox || 0),
          0
        );

        const fractionBox = palletHeaders.reduce(
          (sum, header) => sum + Number(header.fractionBox || 0),
          0
        );

        const totalQty = palletHeaders.reduce(
          (sum, header) => sum + Number(header.totalQty || 0),
          0
        );

        return {
          id: Number(pallet.id),

          palletNoId: pallet.palletNoId,

          date: pallet.date,

          shift: pallet.shift,

          mapAreaRackId: Number(pallet.mapAreaRackId),

          labelType: pallet.labelType,

          userId: Number(pallet.userId),

          timeStmp: pallet.timeStmp,

          // =============================================
          // PALLET SUMMARY
          // =============================================

          totalHeader: palletHeaders.length,

          totalBox: totalBox,

          normalBox: normalBox,

          fractionBox: fractionBox,

          totalQty: totalQty,

          // =============================================
          // HEADER
          // =============================================

          headers: palletHeaders,
        };
      });

      // =====================================================
      // NEWEST PALLET FIRST
      // =====================================================

      results.sort((a, b) => Number(b.id) - Number(a.id));

      // =====================================================
      // GLOBAL SUMMARY
      // =====================================================

      const totalHeader = results.reduce(
        (sum, pallet) => sum + pallet.totalHeader,
        0
      );

      const totalBox = results.reduce(
        (sum, pallet) => sum + pallet.totalBox,
        0
      );

      const normalBox = results.reduce(
        (sum, pallet) => sum + pallet.normalBox,
        0
      );

      const fractionBox = results.reduce(
        (sum, pallet) => sum + pallet.fractionBox,
        0
      );

      const totalQty = results.reduce(
        (sum, pallet) => sum + pallet.totalQty,
        0
      );

      // =====================================================
      // SUCCESS
      // =====================================================

      return res.send({
        message: "fetch_pallet_success",

        summary: {
          totalPallet: results.length,

          totalHeader: totalHeader,

          totalBox: totalBox,

          normalBox: normalBox,

          fractionBox: fractionBox,

          totalQty: totalQty,
        },

        results: results,
      });
    } catch (e) {
      console.error("LIST PALLET ERROR:", e);

      return res.status(500).send({
        error: e.message,
      });
    }
  },

  //part Actual

  listPalletById: async (req, res) => {
    try {
      // =====================================================
      // CONFIG
      // =====================================================

      const CHUNK_SIZE = 500;

      // =====================================================
      // INPUT
      // =====================================================

      const { palletId } = req.body;

      // =====================================================
      // VALIDATE PALLET ID
      // =====================================================

      const palletIdNumber = Number(palletId);

      if (!Number.isInteger(palletIdNumber) || palletIdNumber <= 0) {
        return res.status(400).send({
          message: "invalid_pallet_id",

          error: "palletId is required and must be a positive integer",
        });
      }

      // =====================================================
      // HELPER
      // แบ่ง Array ทีละ 500
      // =====================================================

      const chunkArray = (array, size = CHUNK_SIZE) => {
        const result = [];

        for (let i = 0; i < array.length; i += size) {
          result.push(array.slice(i, i + size));
        }

        return result;
      };

      // =====================================================
      // 1. FETCH PALLET
      //
      // เอาเฉพาะ Pallet เดียวตาม palletId
      // =====================================================

      const pallet = await prisma.pallet.findUnique({
        where: {
          id: palletIdNumber,
        },
      });

      // =====================================================
      // PALLET NOT FOUND
      // =====================================================

      if (!pallet) {
        return res.status(404).send({
          message: "pallet_not_found",

          summary: {
            totalPallet: 0,

            totalHeader: 0,

            totalBox: 0,

            normalBox: 0,

            fractionBox: 0,

            totalQty: 0,
          },

          results: [],
        });
      }

      // =====================================================
      // 2. FETCH HEADER ISSUE
      //
      // ใช้ Cursor ID ทีละ 500
      //
      // แม้ Pallet มีอันเดียว
      // แต่ Header อาจเยอะได้
      // =====================================================

      const headers = [];

      let lastHeaderId = 0;

      while (true) {
        const rows = await prisma.headerIssue.findMany({
          where: {
            palletId: palletIdNumber,

            id: {
              gt: lastHeaderId,
            },
          },

          orderBy: {
            id: "asc",
          },

          take: CHUNK_SIZE,
        });

        if (rows.length === 0) {
          break;
        }

        headers.push(...rows);

        lastHeaderId = Number(rows[rows.length - 1].id);
      }

      // =====================================================
      // 3. FETCH BOX
      //
      // Header ID ทีละ 500
      // และ Box Result ทีละ 500
      // =====================================================

      const boxes = [];

      const headerIds = headers.map((row) => Number(row.id));

      const headerIdChunks = chunkArray(headerIds);

      for (const headerIdChunk of headerIdChunks) {
        let lastBoxId = 0;

        while (true) {
          const rows = await prisma.box.findMany({
            where: {
              headerId: {
                in: headerIdChunk,
              },

              id: {
                gt: lastBoxId,
              },
            },

            orderBy: {
              id: "asc",
            },

            take: CHUNK_SIZE,
          });

          if (rows.length === 0) {
            break;
          }

          boxes.push(...rows);

          lastBoxId = Number(rows[rows.length - 1].id);
        }
      }

      // =====================================================
      // 4. FETCH MAP FRACTION
      //
      // ใช้ boxId เพื่อดูว่า Box ไหนเป็น Fraction
      // =====================================================

      const fractionMaps = [];

      const boxIds = boxes.map((row) => Number(row.id));

      const boxIdChunks = chunkArray(boxIds);

      for (const boxIdChunk of boxIdChunks) {
        let lastMapId = 0;

        while (true) {
          const rows = await prisma.mapHeaderIssueFraction.findMany({
            where: {
              boxId: {
                in: boxIdChunk,
              },

              id: {
                gt: lastMapId,
              },
            },

            orderBy: {
              id: "asc",
            },

            take: CHUNK_SIZE,
          });

          if (rows.length === 0) {
            break;
          }

          fractionMaps.push(...rows);

          lastMapId = Number(rows[rows.length - 1].id);
        }
      }

      // =====================================================
      // 5. FRACTION BOX SET
      //
      // เอา boxId ที่อยู่ใน MapHeaderIssueFraction
      // มาเก็บใน Set
      // =====================================================

      const fractionBoxIdSet = new Set(
        fractionMaps.map((row) => Number(row.boxId))
      );

      // =====================================================
      // 6. GROUP BOX BY HEADER ID
      // =====================================================

      const boxByHeaderId = new Map();

      for (const box of boxes) {
        const headerId = Number(box.headerId);

        if (!boxByHeaderId.has(headerId)) {
          boxByHeaderId.set(headerId, []);
        }

        const isFraction = fractionBoxIdSet.has(Number(box.id));

        boxByHeaderId.get(headerId).push({
          id: Number(box.id),

          headerId: headerId,

          headerClosedId:
            box.headerClosedId == null ? null : Number(box.headerClosedId),

          itemNo: box.itemNo,

          itemName: box.itemName,

          wosNo: box.wosNo,

          dwg: box.dwg,

          dieNo: box.dieNo,

          lotNo: box.lotNo,

          qty: Number(box.qty || 0),

          timeStmp: box.timeStmp,

          status: box.status,

          // ===============================================
          // FRACTION
          // ===============================================

          isFraction: isFraction,

          boxType: isFraction ? "FRACTION" : "NORMAL",
        });
      }

      // =====================================================
      // 7. SORT BOX
      //
      // NORMAL ก่อน
      // FRACTION อยู่ด้านล่าง
      // จากนั้นเรียง ID ASC
      // =====================================================

      for (const [headerId, headerBoxes] of boxByHeaderId.entries()) {
        headerBoxes.sort((a, b) => {
          const typeA = a.isFraction ? 1 : 0;

          const typeB = b.isFraction ? 1 : 0;

          if (typeA !== typeB) {
            return typeA - typeB;
          }

          return Number(a.id) - Number(b.id);
        });

        boxByHeaderId.set(headerId, headerBoxes);
      }

      // =====================================================
      // 8. BUILD HEADER
      // =====================================================

      const palletHeaders = [];

      for (const header of headers) {
        const headerBoxes = boxByHeaderId.get(Number(header.id)) || [];

        const normalBoxes = headerBoxes.filter((box) => !box.isFraction);

        const fractionBoxes = headerBoxes.filter((box) => box.isFraction);

        const totalQty = headerBoxes.reduce(
          (sum, box) => sum + Number(box.qty || 0),

          0
        );

        palletHeaders.push({
          id: Number(header.id),

          palletId: Number(header.palletId),

          labelNo: header.labelNo,

          itemNo: header.itemNo,

          itemName: header.itemName,

          normalQty: Number(header.normalQty || 0),

          fractionQty: Number(header.fractionQty || 0),

          groupId: Number(header.groupId),

          controlLot: header.controlLot,

          moveMentThreeMonth: header.moveMentThreeMonth,

          userId: Number(header.userId),

          specialCode:
          String(
            header.specialCode || ""
          ).trim(),

          timeStmp: header.timeStmp,

          status: header.status,

          // ===============================================
          // HEADER SUMMARY
          // ===============================================

          totalBox: headerBoxes.length,

          normalBox: normalBoxes.length,

          fractionBox: fractionBoxes.length,

          totalQty: totalQty,

          // ===============================================
          // BOX
          // ===============================================

          boxes: headerBoxes,
        });
      }

      // =====================================================
      // HEADER ID ASC
      // =====================================================

      palletHeaders.sort((a, b) => Number(a.id) - Number(b.id));

      // =====================================================
      // 9. PALLET SUMMARY
      // =====================================================

      const totalBox = palletHeaders.reduce(
        (sum, header) => sum + Number(header.totalBox || 0),

        0
      );

      const normalBox = palletHeaders.reduce(
        (sum, header) => sum + Number(header.normalBox || 0),

        0
      );

      const fractionBox = palletHeaders.reduce(
        (sum, header) => sum + Number(header.fractionBox || 0),

        0
      );

      const totalQty = palletHeaders.reduce(
        (sum, header) => sum + Number(header.totalQty || 0),

        0
      );

      // =====================================================
      // 10. BUILD FINAL PALLET
      // =====================================================

      const palletResult = {
        id: Number(pallet.id),

        palletNoId: pallet.palletNoId,

        date: pallet.date,

        shift: pallet.shift,

        mapAreaRackId: Number(pallet.mapAreaRackId),

        labelType: pallet.labelType,

        userId: Number(pallet.userId),

        timeStmp: pallet.timeStmp,

        // =============================================
        // PALLET SUMMARY
        // =============================================

        totalHeader: palletHeaders.length,

        totalBox: totalBox,

        normalBox: normalBox,

        fractionBox: fractionBox,

        totalQty: totalQty,

        // =============================================
        // HEADER
        // =============================================

        headers: palletHeaders,
      };

      // =====================================================
      // SUCCESS
      //
      // Response Format ให้เหมือน listPallet
      // แต่มี Pallet เดียว
      // =====================================================

      return res.send({
        message: "fetch_pallet_by_id_success",

        summary: {
          totalPallet: 1,

          totalHeader: palletResult.totalHeader,

          totalBox: palletResult.totalBox,

          normalBox: palletResult.normalBox,

          fractionBox: palletResult.fractionBox,

          totalQty: palletResult.totalQty,
        },

        results: [palletResult],
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteHeaderBoxInPallet: async (req, res) => {
    try {
      // =====================================================
      // REQUEST
      // =====================================================
  
      const {
        palletId,
        headerId,
        userId,
      } = req.body || {};
  
      // =====================================================
      // CONFIG
      // =====================================================
  
      const CHUNK_SIZE = 500;
  
      // =====================================================
      // CONVERT
      // =====================================================
  
      const palletIdInt = Number(palletId);
  
      const headerIdInt = Number(headerId);
  
      const requestUserId =
        userId == null
          ? null
          : Number(userId);
  
      // =====================================================
      // VALIDATE PALLET ID
      // =====================================================
  
      if (
        !Number.isInteger(palletIdInt) ||
        palletIdInt <= 0
      ) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }
  
      // =====================================================
      // VALIDATE HEADER ID
      // =====================================================
  
      if (
        !Number.isInteger(headerIdInt) ||
        headerIdInt <= 0
      ) {
        return res.status(400).send({
          message: "invalid_headerId",
        });
      }
  
      // =====================================================
      // VALIDATE USER ID
      // userId optional
      //
      // ถ้าไม่ส่งมา จะใช้ userId ของ Pallet
      // =====================================================
  
      if (
        requestUserId != null &&
        (
          !Number.isInteger(requestUserId) ||
          requestUserId <= 0
        )
      ) {
        return res.status(400).send({
          message: "invalid_userId",
        });
      }
  
      // =====================================================
      // TRANSACTION
      // =====================================================
  
      const result = await prisma.$transaction(
        async (tx) => {
          // #################################################
          //
          // 1. CHECK PALLET
          //
          // #################################################
  
          const pallet = await tx.pallet.findFirst({
            where: {
              id: palletIdInt,
  
              status: "use",
            },
  
            select: {
              id: true,
  
              palletNoId: true,
  
              userId: true,
  
              closedState: true,
  
              status: true,
  
              mapAreaRackId: true,
            },
          });
  
          if (!pallet) {
            throw new Error(
              "pallet_not_found"
            );
          }
  
          // =================================================
          // PALLET ต้องยังไม่ Closed
          // =================================================
  
          if (
            String(
              pallet.closedState || ""
            )
              .trim()
              .toLowerCase() === "closed"
          ) {
            throw new Error(
              "pallet_already_closed"
            );
          }
  
          // #################################################
          //
          // 2. CHECK USER
          //
          // ถ้า Request ส่ง userId มา
          // ใช้คนนั้นเป็นผู้ทำรายการ
          //
          // ถ้าไม่ส่ง
          // ใช้ User เดิมของ Pallet
          //
          // #################################################
  
          const actionUserId =
            requestUserId != null
              ? requestUserId
              : Number(
                  pallet.userId
                );
  
          const user =
            await tx.user.findFirst({
              where: {
                id: actionUserId,
  
                status: "use",
              },
  
              select: {
                id: true,
  
                empNo: true,
  
                name: true,
              },
            });
  
          if (!user) {
            throw new Error(
              "user_not_found"
            );
          }
  
          // #################################################
          //
          // 3. CHECK HEADER
          //
          // Header ต้อง:
          //
          // - อยู่ใน Pallet นี้
          // - status = use
          // - ยังไม่ closed
          //
          // #################################################
  
          const header =
            await tx.headerIssue.findFirst({
              where: {
                id: headerIdInt,
  
                palletId: palletIdInt,
  
                status: "use",
  
                OR: [
                  {
                    closedState: null,
                  },
  
                  {
                    closedState: {
                      not: "closed",
                    },
                  },
                ],
              },
  
              select: {
                id: true,
  
                palletId: true,
  
                labelNo: true,
  
                itemNo: true,
  
                itemName: true,
  
                specialCode: true,
  
                normalQty: true,
  
                fractionQty: true,
  
                controlLot: true,
  
                groupId: true,
  
                userId: true,
  
                closedState: true,
  
                status: true,
              },
            });
  
          if (!header) {
            throw new Error(
              "header_not_found_in_pallet"
            );
          }
  
          // #################################################
          //
          // 4. GET ALL ACTIVE BOX
          //
          // เก็บข้อมูล Box ก่อนเปลี่ยนสถานะ
          //
          // #################################################
  
          const boxRows = [];
  
          let lastBoxId = 0;
  
          while (true) {
            const boxChunk =
              await tx.box.findMany({
                where: {
                  headerId:
                    headerIdInt,
  
                  status: "use",
  
                  id: {
                    gt: lastBoxId,
                  },
                },
  
                orderBy: {
                  id: "asc",
                },
  
                take: CHUNK_SIZE,
  
                select: {
                  id: true,
  
                  headerId: true,
  
                  itemNo: true,
  
                  itemName: true,
  
                  wosNo: true,
  
                  dwg: true,
  
                  dieNo: true,
  
                  lotNo: true,
  
                  qty: true,
                },
              });
  
            if (
              boxChunk.length === 0
            ) {
              break;
            }
  
            for (
              const box of boxChunk
            ) {
              boxRows.push({
                boxId: Number(
                  box.id
                ),
  
                headerId: Number(
                  box.headerId
                ),
  
                itemNo: String(
                  box.itemNo || ""
                ),
  
                itemName: String(
                  box.itemName || ""
                ),
  
                wosNo: String(
                  box.wosNo || ""
                ),
  
                dwg: String(
                  box.dwg || ""
                ),
  
                dieNo: String(
                  box.dieNo || ""
                ),
  
                lotNo: String(
                  box.lotNo || ""
                ),
  
                qty: Number(
                  box.qty || 0
                ),
              });
            }
  
            lastBoxId = Number(
              boxChunk[
                boxChunk.length - 1
              ].id
            );
          }
  
          // #################################################
          //
          // 5. GET ACTIVE FRACTION MAP
          //
          // #################################################
  
          const fractionBoxIds = [];
  
          let lastMapId = 0;
  
          while (true) {
            const mapChunk =
              await tx.mapHeaderIssueFraction.findMany({
                where: {
                  headerId:
                    headerIdInt,
  
                  status: "use",
  
                  id: {
                    gt: lastMapId,
                  },
                },
  
                orderBy: {
                  id: "asc",
                },
  
                take: CHUNK_SIZE,
  
                select: {
                  id: true,
  
                  boxId: true,
                },
              });
  
            if (
              mapChunk.length === 0
            ) {
              break;
            }
  
            for (
              const map of mapChunk
            ) {
              fractionBoxIds.push(
                Number(
                  map.boxId
                )
              );
            }
  
            lastMapId = Number(
              mapChunk[
                mapChunk.length - 1
              ].id
            );
          }
  
          const uniqueFractionBoxIds = [
            ...new Set(
              fractionBoxIds
            ),
          ];
  
          // #################################################
          //
          // 6. CREATE CLOSED NO
          //
          // Pattern เดียวกับ closedPallet
          //
          // YY + MONTH CODE + DD + RUNNING 3 DIGIT
          //
          // #################################################
  
          const now = new Date();
  
          const thailandNow =
            new Date(
              now.getTime() +
                7 *
                  60 *
                  60 *
                  1000
            );
  
          const year =
            thailandNow.getUTCFullYear();
  
          const month =
            thailandNow.getUTCMonth() +
            1;
  
          const day =
            thailandNow.getUTCDate();
  
          const yearCode =
            String(year).slice(-2);
  
          let monthCode =
            String(month);
  
          if (month === 10) {
            monthCode = "X";
          } else if (
            month === 11
          ) {
            monthCode = "Y";
          } else if (
            month === 12
          ) {
            monthCode = "Z";
          }
  
          const dayCode =
            String(day).padStart(
              2,
              "0"
            );
  
          // =================================================
          // THAILAND DAY RANGE
          // =================================================
  
          const startOfThailandDay =
            new Date(
              Date.UTC(
                year,
                month - 1,
                day,
                0,
                0,
                0,
                0
              ) -
                7 *
                  60 *
                  60 *
                  1000
            );
  
          const endOfThailandDay =
            new Date(
              startOfThailandDay.getTime() +
                24 *
                  60 *
                  60 *
                  1000
            );
  
          // =================================================
          // COUNT CLOSED TODAY
          // =================================================
  
          const closedCountToday =
            await tx.headerClosed.count({
              where: {
                timeStmp: {
                  gte:
                    startOfThailandDay,
  
                  lt:
                    endOfThailandDay,
                },
              },
            });
  
          const runningNo =
            closedCountToday + 1;
  
          const runningCode =
            String(
              runningNo
            ).padStart(
              3,
              "0"
            );
  
          const closedNo =
            `${yearCode}${monthCode}${dayCode}${runningCode}`;
  
          // #################################################
          //
          // 7. CREATE HEADER CLOSED
          //
          // 1 การ Remove Header
          // = 1 HeaderClosed
          //
          // #################################################
  
          const headerClosed =
            await tx.headerClosed.create({
              data: {
                closedNo:
                  closedNo,
  
                status:
                  "use",
              },
  
              select: {
                id: true,
  
                closedNo: true,
  
                timeStmp: true,
              },
            });
  
          const headerClosedId =
            Number(
              headerClosed.id
            );
  
          // #################################################
          //
          // 8. CREATE HEADER BOX CLOSED
          //
          // เก็บ History ของ Box ทุกตัวก่อนปิด
          //
          // #################################################
  
          let createdHeaderBoxClosedCount =
            0;
  
          for (
            let i = 0;
            i < boxRows.length;
            i += CHUNK_SIZE
          ) {
            const boxChunk =
              boxRows.slice(
                i,
                i + CHUNK_SIZE
              );
  
            if (
              boxChunk.length === 0
            ) {
              continue;
            }
  
            const data =
              boxChunk.map(
                (box) => ({
                  headerClosedId:
                    headerClosedId,
  
                  boxId:
                    Number(
                      box.boxId
                    ),
  
                  headId:
                    headerIdInt,
  
                  palletId:
                    palletIdInt,
  
                  userId:
                    actionUserId,
  
                  status:
                    "use",
                })
              );
  
            const createResult =
              await tx.headerBoxClosed.createMany({
                data: data,
              });
  
            createdHeaderBoxClosedCount +=
              Number(
                createResult.count ||
                  0
              );
          }
  
          // #################################################
          //
          // 9. CLOSE FRACTION MAP
          //
          // Soft Delete
          //
          // #################################################
  
          const closedFractionMaps =
            await tx.mapHeaderIssueFraction.updateMany({
              where: {
                headerId:
                  headerIdInt,
  
                status:
                  "use",
              },
  
              data: {
                status:
                  "delete",
              },
            });
  
          // #################################################
          //
          // 10. CLOSE BOX
          //
          // Box ไม่มี closedState
          // ดังนั้นใช้ status = delete
          //
          // #################################################
  
          const closedBoxes =
            await tx.box.updateMany({
              where: {
                headerId:
                  headerIdInt,
  
                status:
                  "use",
              },
  
              data: {
                status:
                  "delete",
              },
            });
  
          // #################################################
          //
          // 11. CLOSE HEADER
          //
          // เก็บ Record ไว้
          //
          // แต่เอาออกจาก Current Stock
          //
          // #################################################
  
          const closedHeader =
            await tx.headerIssue.updateMany({
              where: {
                id:
                  headerIdInt,
  
                palletId:
                  palletIdInt,
  
                status:
                  "use",
              },
  
              data: {
                closedState:
                  "closed",
  
                status:
                  "delete",
              },
            });
  
          if (
            Number(
              closedHeader.count ||
                0
            ) !== 1
          ) {
            throw new Error(
              "close_header_failed"
            );
          }
  
          // #################################################
          //
          // 12. CHECK REMAINING HEADER
          //
          // Pallet ยังไม่ถูก Close
          //
          // แค่คืนจำนวน Header ที่เหลือ
          //
          // #################################################
  
          const remainingHeaderCount =
            await tx.headerIssue.count({
              where: {
                palletId:
                  palletIdInt,
  
                status:
                  "use",
  
                OR: [
                  {
                    closedState:
                      null,
                  },
  
                  {
                    closedState: {
                      not:
                        "closed",
                    },
                  },
                ],
              },
            });
  
          // #################################################
          //
          // 13. SUMMARY
          //
          // #################################################
  
          const totalQty =
            boxRows.reduce(
              (
                sum,
                box
              ) =>
                sum +
                Number(
                  box.qty ||
                    0
                ),
              0
            );
  
          return {
            // ===============================================
            // PALLET
            // ===============================================
  
            palletId:
              palletIdInt,
  
            palletNoId:
              String(
                pallet.palletNoId ||
                  ""
              ),
  
            mapAreaRackId:
              Number(
                pallet.mapAreaRackId
              ),
  
            // ===============================================
            // HEADER
            // ===============================================
  
            headerId:
              headerIdInt,
  
            labelNo:
              String(
                header.labelNo ||
                  ""
              ),
  
            itemNo:
              String(
                header.itemNo ||
                  ""
              ),
  
            itemName:
              String(
                header.itemName ||
                  ""
              ),
  
            specialCode:
              String(
                header.specialCode ||
                  ""
              ),
  
            controlLot:
              String(
                header.controlLot ||
                  ""
              ),
  
            normalQty:
              Number(
                header.normalQty ||
                  0
              ),
  
            fractionQty:
              Number(
                header.fractionQty ||
                  0
              ),
  
            // ===============================================
            // CLOSED
            // ===============================================
  
            headerClosedId:
              headerClosedId,
  
            closedNo:
              headerClosed.closedNo,
  
            // ===============================================
            // BOX
            // ===============================================
  
            boxIds:
              boxRows.map(
                (box) =>
                  Number(
                    box.boxId
                  )
              ),
  
            fractionBoxIds:
              uniqueFractionBoxIds,
  
            totalBox:
              boxRows.length,
  
            totalQty:
              totalQty,
  
            // ===============================================
            // RESULT
            // ===============================================
  
            createdHeaderBoxClosedCount:
              createdHeaderBoxClosedCount,
  
            closedFractionMapCount:
              Number(
                closedFractionMaps.count ||
                  0
              ),
  
            closedBoxCount:
              Number(
                closedBoxes.count ||
                  0
              ),
  
            closedHeaderCount:
              Number(
                closedHeader.count ||
                  0
              ),
  
            remainingHeaderCount:
              Number(
                remainingHeaderCount ||
                  0
              ),
  
            // ===============================================
            // USER
            // ===============================================
  
            userId:
              Number(
                user.id
              ),
  
            empNo:
              String(
                user.empNo ||
                  ""
              ),
  
            name:
              String(
                user.name ||
                  ""
              ),
          };
        },
  
        // ===================================================
        // TRANSACTION OPTIONS
        // ===================================================
  
        {
          isolationLevel:
            "Serializable",
  
          maxWait:
            10000,
  
          timeout:
            120000,
        }
      );
  
      // =====================================================
      // SOCKET
      // =====================================================
  
      if (global.io) {
        global.io.emit(
          "palletLabel:changed",
          {
            type:
              "palletLabelChange",
  
            action:
              "deleteHeaderBoxInPallet",
  
            ...result,
          }
        );
      }
  
      // =====================================================
      // SUCCESS
      // =====================================================
  
      return res.send({
        message:
          "delete_header_box_in_pallet_success",
  
        data:
          result,
      });
    } catch (e) {
      console.error(
        "DELETE HEADER BOX IN PALLET ERROR:",
        e
      );
  
      // =====================================================
      // PALLET NOT FOUND
      // =====================================================
  
      if (
        e.message ===
        "pallet_not_found"
      ) {
        return res
          .status(404)
          .send({
            message:
              "pallet_not_found",
          });
      }
  
      // =====================================================
      // PALLET ALREADY CLOSED
      // =====================================================
  
      if (
        e.message ===
        "pallet_already_closed"
      ) {
        return res
          .status(409)
          .send({
            message:
              "pallet_already_closed",
          });
      }
  
      // =====================================================
      // USER NOT FOUND
      // =====================================================
  
      if (
        e.message ===
        "user_not_found"
      ) {
        return res
          .status(404)
          .send({
            message:
              "user_not_found",
          });
      }
  
      // =====================================================
      // HEADER NOT FOUND
      // =====================================================
  
      if (
        e.message ===
        "header_not_found_in_pallet"
      ) {
        return res
          .status(404)
          .send({
            message:
              "header_not_found_in_pallet",
          });
      }
  
      // =====================================================
      // CLOSE HEADER FAILED
      // =====================================================
  
      if (
        e.message ===
        "close_header_failed"
      ) {
        return res
          .status(409)
          .send({
            message:
              "close_header_failed",
          });
      }
  
      // =====================================================
      // FOREIGN KEY
      // ปกติ function ใหม่นี้ไม่ควรเกิด P2003
      // เพราะไม่มี Hard Delete Actual Data
      // =====================================================
  
      if (
        e.code === "P2003"
      ) {
        return res
          .status(409)
          .send({
            message:
              "foreign_key_constraint_failed",
  
            error:
              e.message,
          });
      }
  
      // =====================================================
      // OTHER ERROR
      // =====================================================
  
      return res
        .status(500)
        .send({
          message:
            "delete_header_box_in_pallet_error",
  
          error:
            e.message,
        });
    }
  },

  addHeaderInPallet: async (req, res) => {
    try {
      const {
        palletId,
        itemNo,
        itemName,
        groupId,
        controlLot,
        moveMentThreeMonth,
        normalQty,
        fractionQty,
        userId,
        specialCode
      } = req.body;

      if (
        userId == null ||
        groupId == null ||
        normalQty == null ||
        fractionQty == null ||
        palletId == null ||
        !itemNo ||
        !itemName ||
        !moveMentThreeMonth 
      ) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headerIssueTemp = await prisma.headerIssueTempTAC.create({
        data: {
          palletId: Number(palletId),
          itemNo: itemNo,
          itemName: itemName,
          groupId: Number(groupId),
          controlLot: String(controlLot || ""),
          normalQty: Number(normalQty),
          fractionQty: Number(fractionQty),
          moveMentThreeMonth: moveMentThreeMonth,
          userId: Number(userId),
          specialCode: String(specialCode || ""),
        },
      });

      return res.send({
        message: "add_issue_header_temp_success",
        data: headerIssueTemp,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  addBoxInpallet: async (req, res) => {
    try {
      const { headTempTacId, itemNo, itemName, wosNo, dwg, dieNo, lotNo, qty } =
        req.body;

      if (
        headTempTacId == null ||
        !itemNo ||
        !itemName ||
        !wosNo ||
        !dwg ||
        !dieNo ||
        !lotNo ||
        qty == null
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const checkBoxByItemMaster = await prisma.partMaster.findFirst({
        where: {
          itemNo: itemNo,
          status: "use",
        },
      });

      if (!checkBoxByItemMaster) {
        return res
          .status(400)
          .send({ message: "ไม่มี ItemNo และ ItemName นี้ในระบบ" });
      }

      //check in table box before scan receive temp
      const latestBoxIssue = await prisma.box.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },

        orderBy: {
          id: "desc",
        },
      });

      if (latestBoxIssue) {
        const checkLatestBoxClosed = await prisma.headerBoxClosed.findFirst({
          where: {
            boxId: latestBoxIssue.id,

            status: "use",
          },
        });

        if (!checkLatestBoxClosed) {
          return res.status(400).send({
            message: "WOS No นี้ยังอยู่ในระบบ",
          });
        }
      }

      const checkBoxRepeat = await prisma.boxIssueTemp.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxRepeat) {
        return res
          .status(400)
          .send({ message: "WOS No นี้ถูก Scan ไปแล้ว ของ Pallet ใหม่" });
      }

      const CheckBoxTacRepeat = await prisma.boxTAC.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (CheckBoxTacRepeat) {
        return res
          .status(400)
          .send({ message: "WOS No นี้ถูก Scan ไปแล้ว ของ Pallet เดิม" });
      }

      const boxIssueTemp = await prisma.boxTAC.create({
        data: {
          headerId: parseInt(headTempTacId),
          itemNo: itemNo,
          itemName: itemName,
          wosNo: wosNo,
          dwg: dwg,
          dieNo: dieNo,
          lotNo: lotNo,
          qty: parseInt(qty),
        },
      });

      return res.send({
        message: "add_box_issue_temp_tac_success",
        data: boxIssueTemp,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  mapFractionTac: async (req, res) => {
    try {
      const { headTempTacId, itemNo, itemName, wosNo, dwg, dieNo, lotNo, qty } =
        req.body;

      if (
        headTempTacId == null ||
        !itemNo ||
        !itemName ||
        !wosNo ||
        !dwg ||
        !dieNo ||
        !lotNo ||
        qty == null
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const checkHeaderTempTAC = await prisma.headerIssueTempTAC.findFirst({
        where: {
          id: parseInt(headTempTacId),
          status: "use",
        },
      });

      if (!checkHeaderTempTAC) {
        return res
          .status(400)
          .send({ message: "header_issueTempTac_notFound" });
      }

      const checkBoxByItemMaster = await prisma.partMaster.findFirst({
        where: {
          itemNo: itemNo,
          status: "use",
        },
      });

      if (!checkBoxByItemMaster) {
        return res
          .status(400)
          .send({ message: "ไม่มี ItemNo และ ItemName นี้ในระบบ" });
      }

      //check in table box before scan receive temp
      const latestBoxIssue = await prisma.box.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },

        orderBy: {
          id: "desc",
        },
      });

      if (latestBoxIssue) {
        const checkLatestBoxClosed = await prisma.headerBoxClosed.findFirst({
          where: {
            boxId: latestBoxIssue.id,

            status: "use",
          },
        });

        if (!checkLatestBoxClosed) {
          return res.status(400).send({
            message: "WOS No นี้ยังอยู่ในระบบ",
          });
        }
      }

      const checkBoxRepeat = await prisma.boxIssueTemp.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxRepeat) {
        return res
          .status(400)
          .send({ message: "WOS No นี้ถูก Scan ไปแล้วใน Pallet ใหม่" });
      }

      const checkBoxTacRepeat = await prisma.boxTAC.findFirst({
        where: {
          wosNo: wosNo,
          status: "use",
        },
      });

      if (checkBoxTacRepeat) {
        return res
          .status(400)
          .send({ message: "WOS No นี้ถูก Scan ไปแล้วใน Pallet เดิม" });
      }

      const result = await prisma.$transaction(async (tx) => {
        const boxIssueTempTAC = await tx.boxTAC.create({
          data: {
            headerId: parseInt(headTempTacId),
            itemNo: itemNo,
            itemName: itemName,
            wosNo: wosNo,
            dwg: dwg,
            dieNo: dieNo,
            lotNo: lotNo,
            qty: parseInt(qty),
          },
        });

        const mapHeaderIssueTempFractionTAC =
          await tx.mapHeaderIssueFractionTAC.create({
            data: {
              headerId: parseInt(headTempTacId),
              boxId: parseInt(boxIssueTempTAC.id),
            },
          });

        return {
          boxIssueTempTAC,
          mapHeaderIssueTempFractionTAC,
        };
      });

      return res.send({
        message: "map_fractionTac_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  fetchHeaderTempTac: async (req, res) => {
    try {
      const { palletId, userId } = req.body || {};

      const palletIdInt = Number(palletId);
      const userIdInt = Number(userId);

      if (!Number.isInteger(palletIdInt) || palletIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }

      if (!Number.isInteger(userIdInt) || userIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_userId",
        });
      }

      const results = await prisma.headerIssueTempTAC.findMany({
        where: {
          palletId: palletIdInt,
          userId: userIdInt,
          status: "use",
        },

        orderBy: {
          id: "asc",
        },
      });

      return res.send({
        message: "fetch_header_temp_tac_success",

        count: results.length,

        results: results,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  fetchBoxTac: async (req, res) => {
    try {
      const { headTempTacId } = req.body;

      const results = await prisma.boxTAC.findMany({
        where: {
          headerId: parseInt(headTempTacId),
          status: "use",
        },

        orderBy: {
          id: "asc",
        },
      });

      return res.send({
        message: "fetch_box_temp_tac_success",
        results: results,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  fetchBoxFractionTac: async (req, res) => {
    try {
      const { headTempTacId } = req.body || {};
      const headTempTacIdInt = Number(headTempTacId);

      if (!Number.isInteger(headTempTacIdInt) || headTempTacIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_headTempTacId",
        });
      }

      const fractionMaps = await prisma.mapHeaderIssueFractionTAC.findMany({
        where: {
          headerId: headTempTacIdInt,

          status: "use",
        },

        orderBy: {
          id: "asc",
        },

        select: {
          id: true,

          headerId: true,

          boxId: true,
        },
      });

      if (fractionMaps.length === 0) {
        return res.send({
          message: "fetch_box_fraction_tac_success",

          count: 0,

          results: [],
        });
      }

      const boxIds = [
        ...new Set(
          fractionMaps
            .map((row) => Number(row.boxId))
            .filter((id) => Number.isInteger(id) && id > 0)
        ),
      ];

      const boxes = await prisma.boxTAC.findMany({
        where: {
          id: {
            in: boxIds,
          },

          headerId: headTempTacIdInt,

          status: "use",
        },

        orderBy: {
          id: "asc",
        },
      });

      return res.send({
        message: "fetch_box_fraction_tac_success",

        count: boxes.length,

        results: boxes,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteByBoxTacId: async (req, res) => {
    try {
      const { boxId } = req.body;

      if (boxId == null) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const current = await prisma.boxTAC.findFirst({
        where: { id: parseInt(boxId), status: "use" },
        select: { id: true },
      });

      if (!current) {
        return res.status(404).send({ message: "boxTempTac_not_found" });
      }

      const deleted = await prisma.boxTAC.delete({
        where: {
          id: parseInt(boxId),
        },
      });

      return res.send({ message: "delete_box_tempTac_success", data: deleted });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteAllBoxTac: async (req, res) => {
    try {
      const { headTacId } = req.body || {};

      const headTacIdInt = Number(headTacId);

      if (!Number.isInteger(headTacIdInt) || headTacIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_headTacId",
        });
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const headerTac = await tx.headerIssueTempTAC.findUnique({
            where: {
              id: headTacIdInt,
            },

            select: {
              id: true,

              palletId: true,

              itemNo: true,

              itemName: true,
            },
          });

          if (!headerTac) {
            throw new Error("header_tac_not_found");
          }

          const fractionMaps = await tx.mapHeaderIssueFractionTAC.findMany({
            where: {
              headerId: headTacIdInt,

              status: "use",
            },

            select: {
              boxId: true,
            },
          });

          const fractionBoxIds = [
            ...new Set(
              fractionMaps
                .map((row) => Number(row.boxId))
                .filter((id) => Number.isInteger(id) && id > 0)
            ),
          ];

          const normalBoxes = await tx.boxTAC.findMany({
            where: {
              headerId: headTacIdInt,

              status: "use",

              ...(fractionBoxIds.length > 0
                ? {
                    id: {
                      notIn: fractionBoxIds,
                    },
                  }
                : {}),
            },

            orderBy: {
              id: "asc",
            },

            select: {
              id: true,
            },
          });

          const normalBoxIds = normalBoxes
            .map((row) => Number(row.id))
            .filter((id) => Number.isInteger(id) && id > 0);

          if (normalBoxIds.length === 0) {
            return {
              headTacId: headTacIdInt,

              deletedBoxCount: 0,

              deletedBoxIds: [],

              fractionBoxIds: fractionBoxIds,
            };
          }

          const deletedBoxes = await tx.boxTAC.deleteMany({
            where: {
              id: {
                in: normalBoxIds,
              },

              headerId: headTacIdInt,
            },
          });

          return {
            headTacId: headTacIdInt,

            deletedBoxCount: Number(deletedBoxes.count || 0),

            deletedBoxIds: normalBoxIds,

            fractionBoxIds: fractionBoxIds,
          };
        },

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      return res.send({
        message: "delete_all_box_tac_success",

        data: result,
      });
    } catch (e) {
      // HEADER TAC NOT FOUND
      if (e.message === "header_tac_not_found") {
        return res.status(404).send({
          message: "header_tac_not_found",
        });
      }
      // FOREIGN KEY ERROR
      if (e.code === "P2003") {
        return res.status(409).send({
          message: "box_tac_is_still_in_use",

          error: e.message,
        });
      }
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteAllBoxFractionTacId: async (req, res) => {
    try {
      const { headTacId } = req.body || {};

      const headTacIdInt = Number(headTacId);

      if (!Number.isInteger(headTacIdInt) || headTacIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_headTacId",
        });
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const headerTac = await tx.headerIssueTempTAC.findUnique({
            where: {
              id: headTacIdInt,
            },

            select: {
              id: true,

              palletId: true,

              itemNo: true,

              itemName: true,
            },
          });

          if (!headerTac) {
            throw new Error("header_tac_not_found");
          }

          const fractionMaps = await tx.mapHeaderIssueFractionTAC.findMany({
            where: {
              headerId: headTacIdInt,
            },

            orderBy: {
              id: "asc",
            },

            select: {
              id: true,

              boxId: true,
            },
          });

          if (fractionMaps.length === 0) {
            return {
              headTacId: headTacIdInt,

              deletedMapCount: 0,

              deletedBoxCount: 0,

              deletedBoxIds: [],
            };
          }

          const fractionBoxIds = [
            ...new Set(
              fractionMaps
                .map((row) => Number(row.boxId))
                .filter((id) => Number.isInteger(id) && id > 0)
            ),
          ];

          const boxes = await tx.boxTAC.findMany({
            where: {
              headerId: headTacIdInt,

              id: {
                in: fractionBoxIds,
              },
            },

            orderBy: {
              id: "asc",
            },

            select: {
              id: true,
            },
          });

          const boxIdsToDelete = boxes
            .map((row) => Number(row.id))
            .filter((id) => Number.isInteger(id) && id > 0);

          const deletedMaps = await tx.mapHeaderIssueFractionTAC.deleteMany({
            where: {
              headerId: headTacIdInt,
            },
          });

          let deletedBoxCount = 0;

          if (boxIdsToDelete.length > 0) {
            const deletedBoxes = await tx.boxTAC.deleteMany({
              where: {
                headerId: headTacIdInt,

                id: {
                  in: boxIdsToDelete,
                },
              },
            });

            deletedBoxCount = Number(deletedBoxes.count || 0);
          }

          return {
            headTacId: headTacIdInt,

            deletedMapCount: Number(deletedMaps.count || 0),

            deletedBoxCount: deletedBoxCount,

            deletedBoxIds: boxIdsToDelete,
          };
        },

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      return res.send({
        message: "delete_all_box_fraction_tac_success",

        data: result,
      });
    } catch (e) {
      console.error("DELETE ALL BOX FRACTION TAC ERROR:", e);

      if (e.message === "header_tac_not_found") {
        return res.status(404).send({
          message: "header_tac_not_found",
        });
      }

      if (e.code === "P2003") {
        return res.status(409).send({
          message: "box_tac_is_still_in_use",

          error: e.message,
        });
      }

      return res.status(500).send({
        error: e.message,
      });
    }
  },

  editQtyBoxTac: async (req, res) => {
    try {
      const { headTacId, boxId, qty } = req.body;

      if (headTacId == null || boxId == null || qty == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const headTempIdInt = parseInt(headTacId);
      const boxTempIdInt = parseInt(boxId);
      const qtyInt = parseInt(qty);

      if (
        Number.isNaN(headTempIdInt) ||
        Number.isNaN(boxTempIdInt) ||
        Number.isNaN(qtyInt)
      ) {
        return res.status(400).send({
          message: "invalid_number_fields",
        });
      }

      if (qtyInt <= 0) {
        return res.status(400).send({
          message: "invalid_qty",
        });
      }

      const checkBoxTacTemp = await prisma.boxTAC.findFirst({
        where: {
          id: boxTempIdInt,
          headerId: headTempIdInt,
          status: "use",
        },
      });

      if (!checkBoxTacTemp) {
        return res.status(400).send({
          message: "box_tacTemp_notFound",
        });
      }

      const update = await prisma.boxTAC.update({
        where: {
          id: boxTempIdInt,
        },
        data: {
          qty: qtyInt,
        },
      });

      return res.send({
        message: "update_boxTacTemp_success",
        data: update,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteHeaderTac: async (req, res) => {
    try {
      const { headTacId, userId } = req.body || {};
      const headTacIdInt = Number(headTacId);
      const userIdInt = Number(userId);

      if (!Number.isInteger(headTacIdInt) || headTacIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_headTacId",
        });
      }

      if (!Number.isInteger(userIdInt) || userIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_userId",
        });
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const headerTac = await tx.headerIssueTempTAC.findFirst({
            where: {
              id: headTacIdInt,

              userId: userIdInt,
            },

            select: {
              id: true,

              palletId: true,

              itemNo: true,

              itemName: true,

              userId: true,
            },
          });

          if (!headerTac) {
            throw new Error("header_tac_not_found");
          }

          const deletedMaps = await tx.mapHeaderIssueFractionTAC.deleteMany({
            where: {
              headerId: headTacIdInt,
            },
          });

          const deletedBoxes = await tx.boxTAC.deleteMany({
            where: {
              headerId: headTacIdInt,
            },
          });

          const deletedHeader = await tx.headerIssueTempTAC.delete({
            where: {
              id: headTacIdInt,
            },
          });

          return {
            headTacId: headTacIdInt,

            userId: userIdInt,

            palletId: headerTac.palletId,

            itemNo: headerTac.itemNo,

            itemName: headerTac.itemName,

            deletedMapCount: Number(deletedMaps.count || 0),

            deletedBoxCount: Number(deletedBoxes.count || 0),

            deletedHeaderCount: deletedHeader ? 1 : 0,
          };
        },

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      return res.send({
        message: "delete_header_tac_success",

        data: result,
      });
    } catch (e) {
      if (e.message === "header_tac_not_found") {
        return res.status(404).send({
          message: "header_tac_not_found",
        });
      }

      if (e.code === "P2003") {
        return res.status(409).send({
          message: "header_tac_is_still_in_use",

          error: e.message,
        });
      }

      return res.status(500).send({
        error: e.message,
      });
    }
  },

  deleteboxfractionTac: async (req, res) => {
    try {
      const { boxId } = req.body;

      if (boxId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const boxIdInt = Number(boxId);

      if (!Number.isInteger(boxIdInt) || boxIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_boxId",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // CHECK BOX
        const box = await tx.boxTAC.findUnique({
          where: {
            id: boxIdInt,
          },

          select: {
            id: true,

            headerId: true,
          },
        });

        if (!box) {
          throw new Error("box_tac_not_found");
        }

        // DELETE FRACTION MAP FIRST
        const deleteMapBox = await tx.mapHeaderIssueFractionTAC.deleteMany({
          where: {
            boxId: boxIdInt,
          },
        });
        // DELETE BOX TAC
        const deleteBox = await tx.boxTAC.delete({
          where: {
            id: boxIdInt,
          },
        });

        return {
          boxId: boxIdInt,

          headerId: box.headerId,

          deletedMapCount: Number(deleteMapBox.count || 0),

          deleteBox: deleteBox,
        };
      });

      return res.send({
        message: "delete_boxFraction_tac_success",

        data: result,
      });
    } catch (e) {
      if (e.message === "box_tac_not_found") {
        return res.status(404).send({
          message: "box_tac_not_found",
        });
      }

      return res.status(500).send({
        error: e.message,
      });
    }
  },

  editHeaderTac: async (req, res) => {
    try {
      const {
        headTacId,
        itemNo,
        itemName,
        groupId,
        controlLot,
        moveMentThreeMonth,
        normalQty,
        fractionQty,
        specialCode
      } = req.body;

      // =====================================================
      // VALIDATE REQUIRED FIELD
      // =====================================================

      if (
        headTacId == null ||
        groupId == null ||
        normalQty == null ||
        fractionQty == null ||
        !itemNo ||
        !itemName ||
        !moveMentThreeMonth
      ) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      // =====================================================
      // CONVERT VALUE
      // =====================================================

      const headTacIdInt = Number(headTacId);

      const groupIdInt = Number(groupId);

      const normalQtyInt = Number(normalQty);

      const fractionQtyInt = Number(fractionQty);

      // =====================================================
      // VALIDATE NUMBER
      // =====================================================

      if (!Number.isInteger(headTacIdInt) || headTacIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_headTacId",
        });
      }

      if (!Number.isInteger(groupIdInt) || groupIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_groupId",
        });
      }

      if (!Number.isInteger(normalQtyInt) || normalQtyInt < 0) {
        return res.status(400).send({
          message: "invalid_normalQty",
        });
      }

      if (!Number.isInteger(fractionQtyInt) || fractionQtyInt < 0) {
        return res.status(400).send({
          message: "invalid_fractionQty",
        });
      }

      const checkHeaderTac = await prisma.headerIssueTempTAC.findFirst({
        where: {
          id: headTacIdInt,
          status: "use",
        },
      });

      if (!checkHeaderTac) {
        return res.status(404).send({
          message: "header_tac_notFound",
        });
      }

      const result = await prisma.headerIssueTempTAC.update({
        where: {
          id: headTacIdInt,
        },

        data: {
          itemNo: String(itemNo).trim(),

          itemName: String(itemName).trim(),

          groupId: groupIdInt,

          controlLot: String(controlLot || "").trim(),

          moveMentThreeMonth: String(moveMentThreeMonth).trim(),

          normalQty: normalQtyInt,

          fractionQty: fractionQtyInt,

          specialCode: String(specialCode || "")
        },
      });

      return res.send({
        message: "edit_header_tac_success",
        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  saveNewHeaderTac: async (req, res) => {
    try {
      const { palletId } = req.body;

      const CHUNK_SIZE = 500;

      if (palletId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const palletIdInt = Number(palletId);

      if (!Number.isInteger(palletIdInt) || palletIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }

      // =====================================================
      // CHECK PALLET REAL
      // Pallet นี้มีอยู่แล้ว
      // เราแค่จะเพิ่ม Header ใหม่เข้าไป
      // =====================================================

      const checkPallet = await prisma.pallet.findFirst({
        where: {
          id: palletIdInt,
          status: "use",
        },

        select: {
          id: true,
          palletNoId: true,
          date: true,
          shift: true,
          status: true,
        },
      });

      if (!checkPallet) {
        return res.status(400).send({
          message: "Pallet_notFound",
        });
      }

      // =====================================================
      // TRANSACTION
      // =====================================================

      const result = await prisma.$transaction(
        async (tx) => {
          // ###################################################
          // 1. PREPARE LABEL NO
          // HeaderIssue.labelNo เป็น required
          // ###################################################

          const thailandNow = new Date(Date.now() + 7 * 60 * 60 * 1000);

          const year = thailandNow.getUTCFullYear();

          const month = thailandNow.getUTCMonth() + 1;

          const day = thailandNow.getUTCDate();

          // 2026 -> 26
          const yearCode = String(year).slice(-2);

          // 1-9 = 1-9
          // 10 = X
          // 11 = Y
          // 12 = Z
          let monthCode = "";

          if (month === 10) {
            monthCode = "X";
          } else if (month === 11) {
            monthCode = "Y";
          } else if (month === 12) {
            monthCode = "Z";
          } else {
            monthCode = String(month);
          }

          // 1 -> 01
          const dayCode = String(day).padStart(2, "0");

          const dailyPrefix = `${yearCode}${monthCode}${dayCode}`;

          // ===================================================
          // FIND LAST HEADER LABEL
          // ===================================================

          const lastHeaderLabel = await tx.headerIssue.findFirst({
            where: {
              labelNo: {
                startsWith: dailyPrefix,
              },
            },

            orderBy: {
              labelNo: "desc",
            },

            select: {
              labelNo: true,
            },
          });

          let nextLabelRunning = 1;

          if (lastHeaderLabel?.labelNo) {
            const lastRunningText = String(lastHeaderLabel.labelNo).slice(-3);

            const lastRunning = Number(lastRunningText);

            if (Number.isInteger(lastRunning) && lastRunning > 0) {
              nextLabelRunning = lastRunning + 1;
            }
          }

          // ###################################################
          // SUMMARY
          // ###################################################

          let createdHeaderCount = 0;

          let createdBoxCount = 0;

          let createdFractionMapCount = 0;

          // LOC ADD IN PALLET COUNT
          let createdLocAddInPalletCount = 0;

          let deletedTacHeaderCount = 0;

          let deletedTacBoxCount = 0;

          let deletedTacFractionMapCount = 0;

          const headTacIds = [];

          const createdHeaders = [];

          // ###################################################
          // 2. LOAD HEADER TAC
          // palletId จาก req.body
          // อ่านครั้งละ 500
          // ###################################################

          let lastHeadTacId = 0;

          while (true) {
            const headerTacChunk = await tx.headerIssueTempTAC.findMany({
              where: {
                palletId: palletIdInt,

                status: "use",

                id: {
                  gt: lastHeadTacId,
                },
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,
            });

            if (headerTacChunk.length === 0) {
              break;
            }

            // =================================================
            // LOOP HEADER TAC
            // =================================================

            for (const headerTac of headerTacChunk) {
              const headTacId = Number(headerTac.id);

              headTacIds.push(headTacId);

              // ===============================================
              // LABEL NO
              // ===============================================

              if (nextLabelRunning > 999) {
                throw new Error("label_daily_running_over_999");
              }

              const labelRunningCode = String(nextLabelRunning).padStart(
                3,
                "0"
              );

              const labelNo = `${dailyPrefix}${labelRunningCode}`;

              // #################################################
              // 3. HEADER TAC -> HEADER ISSUE REAL
              // #################################################

              const newHeader = await tx.headerIssue.create({
                data: {
                  labelNo: labelNo,

                  // Pallet จริงเดิม
                  palletId: palletIdInt,

                  itemNo: headerTac.itemNo,

                  itemName: headerTac.itemName,

                  normalQty: Number(headerTac.normalQty || 0),

                  fractionQty: Number(headerTac.fractionQty || 0),

                  groupId: Number(headerTac.groupId),

                  controlLot: String(headerTac.controlLot || "").trim(),

                  moveMentThreeMonth: headerTac.moveMentThreeMonth,

                  userId: Number(headerTac.userId),

                  specialCode: String(
                    headerTac.specialCode || ""
                  ).trim(),

                  status: headerTac.status || "use",
                },
              });

              createdHeaderCount++;

              createdHeaders.push({
                headTacId: headTacId,

                headerId: Number(newHeader.id),

                labelNo: labelNo,

                itemNo: newHeader.itemNo,

                userId: Number(headerTac.userId),
              });

              nextLabelRunning++;

              // #################################################
              // 4. BOX TAC ของ HEADER นี้
              // อ่านครั้งละ 500
              // #################################################

              let lastBoxTacId = 0;

              while (true) {
                const boxTacChunk = await tx.boxTAC.findMany({
                  where: {
                    headerId: headTacId,

                    status: "use",

                    id: {
                      gt: lastBoxTacId,
                    },
                  },

                  orderBy: {
                    id: "asc",
                  },

                  take: CHUNK_SIZE,
                });

                if (boxTacChunk.length === 0) {
                  break;
                }

                // =============================================
                // BOX TAC IDS
                // =============================================

                const boxTacIds = boxTacChunk.map((box) => Number(box.id));

                // #################################################
                // 5. CHECK FRACTION BOX
                // headTacId + boxId
                // #################################################

                const fractionTacMaps =
                  await tx.mapHeaderIssueFractionTAC.findMany({
                    where: {
                      headerId: headTacId,

                      boxId: {
                        in: boxTacIds,
                      },

                      status: "use",
                    },

                    select: {
                      id: true,

                      headerId: true,

                      boxId: true,

                      status: true,
                    },
                  });

                // boxId ที่อยู่ใน Set นี้
                // คือ Box เศษ

                const fractionTacByBoxId = new Map();

                for (const fractionMap of fractionTacMaps) {
                  fractionTacByBoxId.set(
                    Number(fractionMap.boxId),
                    fractionMap
                  );
                }

                // #################################################
                // 6. BOX TAC -> BOX REAL
                // #################################################

                for (const boxTac of boxTacChunk) {
                  const boxTacId = Number(boxTac.id);

                  // =============================================
                  // CREATE BOX REAL
                  // =============================================

                  const newBox = await tx.box.create({
                    data: {
                      // Header REAL ที่เพิ่งสร้าง
                      headerId: Number(newHeader.id),

                      headerClosedId: null,

                      itemNo: boxTac.itemNo,

                      itemName: boxTac.itemName,

                      wosNo: boxTac.wosNo,

                      dwg: boxTac.dwg,

                      dieNo: boxTac.dieNo,

                      lotNo: boxTac.lotNo,

                      qty: Number(boxTac.qty),

                      status: boxTac.status || "use",
                    },
                  });

                  createdBoxCount++;

                  // ################################################
                  //
                  // 7. ถ้า Box TAC ตัวนี้เป็น Fraction
                  //
                  // MapHeaderIssueFractionTAC
                  //          ↓
                  // MapHeaderIssueFraction REAL
                  //
                  // ################################################

                  const fractionTacMap = fractionTacByBoxId.get(boxTacId);

                  if (fractionTacMap) {
                    await tx.mapHeaderIssueFraction.create({
                      data: {
                        // Header ใหม่
                        headerId: Number(newHeader.id),

                        // Box ใหม่
                        //
                        // ห้ามใช้ boxTacId
                        boxId: Number(newBox.id),

                        status: fractionTacMap.status || "use",
                      },
                    });

                    createdFractionMapCount++;
                  }
                }

                // =============================================
                // NEXT BOX CHUNK
                // =============================================

                lastBoxTacId = Number(boxTacChunk[boxTacChunk.length - 1].id);
              }
            }

            // =================================================
            // NEXT HEADER CHUNK
            // =================================================

            lastHeadTacId = Number(
              headerTacChunk[headerTacChunk.length - 1].id
            );
          }

          // ###################################################
          // 8. NO HEADER TAC
          // ###################################################

          if (headTacIds.length === 0) {
            throw new Error("header_tac_not_found");
          }

          // ###################################################
          //
          // 8.5 CREATE LOC ADD IN PALLET
          //
          // Header ใหม่ทุกตัวที่ถูก Add เข้า Pallet เดิม
          // ต้องมี Record ใน LocAddInPallet
          //
          // ###################################################

          // =====================================================
          // BUILD LOC DATA
          //
          // userId = คนที่เป็นเจ้าของ Header TAC นั้น
          // =====================================================

          const locAddInPalletData = createdHeaders.map((header) => {
            return {
              palletId: palletIdInt,

              headId: Number(header.headerId),

              userId: Number(header.userId),
            };
          });

          // =====================================================
          // CREATE LOC ADD IN PALLET
          // =====================================================

          if (locAddInPalletData.length > 0) {
            const createdLoc = await tx.locAddInPallet.createMany({
              data: locAddInPalletData,
            });

            createdLocAddInPalletCount = Number(createdLoc.count || 0);
          }

          // =====================================================
          // VERIFY CREATE COUNT
          // =====================================================

          if (createdLocAddInPalletCount !== createdHeaderCount) {
            const error = new Error("loc_add_in_pallet_incomplete");

            error.data = {
              palletId: palletIdInt,

              headerCount: createdHeaderCount,

              locCreatedCount: createdLocAddInPalletCount,
            };

            throw error;
          }

          // =====================================================
          // VERIFY FROM DATABASE
          // =====================================================

          const newHeaderIds = createdHeaders.map((header) =>
            Number(header.headerId)
          );

          const verifyLocCount = await tx.locAddInPallet.count({
            where: {
              palletId: palletIdInt,

              headId: {
                in: newHeaderIds,
              },
            },
          });

          if (verifyLocCount !== createdHeaderCount) {
            const error = new Error("loc_add_in_pallet_verify_failed");

            error.data = {
              palletId: palletIdInt,

              headerCount: createdHeaderCount,

              locCount: verifyLocCount,
            };

            throw error;
          }

          // ###################################################
          //
          // 9. DELETE TAC AFTER COPY SUCCESS
          //
          // ต้องลบ CHILD ก่อน PARENT
          //
          // MapHeaderIssueFractionTAC
          //          ↓
          // BoxTAC
          //          ↓
          // HeaderIssueTempTAC
          //
          // ###################################################

          for (let i = 0; i < headTacIds.length; i += CHUNK_SIZE) {
            const headTacIdChunk = headTacIds.slice(i, i + CHUNK_SIZE);

            // ===============================================
            // DELETE FRACTION MAP TAC
            // ===============================================

            const deleteFractionMap =
              await tx.mapHeaderIssueFractionTAC.deleteMany({
                where: {
                  headerId: {
                    in: headTacIdChunk,
                  },
                },
              });

            deletedTacFractionMapCount += Number(deleteFractionMap.count || 0);

            // ===============================================
            // DELETE BOX TAC
            // ===============================================

            const deleteBoxTac = await tx.boxTAC.deleteMany({
              where: {
                headerId: {
                  in: headTacIdChunk,
                },
              },
            });

            deletedTacBoxCount += Number(deleteBoxTac.count || 0);

            // ===============================================
            // DELETE HEADER TAC
            // ===============================================

            const deleteHeaderTac = await tx.headerIssueTempTAC.deleteMany({
              where: {
                id: {
                  in: headTacIdChunk,
                },

                palletId: palletIdInt,
              },
            });

            deletedTacHeaderCount += Number(deleteHeaderTac.count || 0);
          }

          return {
            palletId: palletIdInt,

            palletNoId: checkPallet.palletNoId,

            createdHeaderCount: createdHeaderCount,

            createdBoxCount: createdBoxCount,

            createdFractionMapCount: createdFractionMapCount,

            // LOC ADD IN PALLET
            createdLocAddInPalletCount: createdLocAddInPalletCount,

            locAddInPalletVerified:
              createdLocAddInPalletCount === createdHeaderCount,

            deletedTacHeaderCount: deletedTacHeaderCount,

            deletedTacBoxCount: deletedTacBoxCount,

            deletedTacFractionMapCount: deletedTacFractionMapCount,

            createdHeaders: createdHeaders,
          };
        },

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      // ✅ ส่งสัญญาณไปให้ทุก client รู้ว่ามีการเปลี่ยนแปลง
      if (global.io) {
        global.io.emit("palletLabel:changed", {
          type: "palletLabelChange",
          ...result,
        });
      }

      return res.send({
        message: "save_new_header_tac_success",

        data: result,
      });
    } catch (e) {
      if (e.message === "header_tac_not_found") {
        return res.status(404).send({
          message: "header_tac_not_found",
        });
      }

      if (e.message === "label_daily_running_over_999") {
        return res.status(400).send({
          message: "label_daily_running_over_999",
        });
      }

      if (e.message === "loc_add_in_pallet_incomplete") {
        return res.status(500).send({
          message: "loc_add_in_pallet_incomplete",

          displayMessage: "สร้างประวัติ Add Header เข้า Pallet ไม่ครบ",

          data: e.data || null,
        });
      }

      if (e.message === "loc_add_in_pallet_verify_failed") {
        return res.status(500).send({
          message: "loc_add_in_pallet_verify_failed",

          displayMessage:
            "ตรวจสอบประวัติ Add Header เข้า Pallet แล้วจำนวนไม่ตรงกัน",

          data: e.data || null,
        });
      }

      return res.status(500).send({
        error: e.message,
      });
    }
  },

  //admin hard delete
  deletePallet: async (req, res) => {
    try {
      const { palletId } = req.body;

      const CHUNK_SIZE = 500;

      if (palletId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const palletIdInt = Number(palletId);

      if (!Number.isInteger(palletIdInt) || palletIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }

      const checkPallet = await prisma.pallet.findUnique({
        where: {
          id: palletIdInt,
        },

        select: {
          id: true,

          palletNoId: true,

          status: true,
        },
      });

      if (!checkPallet) {
        return res.status(404).send({
          message: "Pallet_notFound",
        });
      }

      const result = await prisma.$transaction(
        async (tx) => {
          // =================================================
          // SUMMARY
          // =================================================

          let deletedHeaderCount = 0;

          let deletedBoxCount = 0;

          let deletedFractionMapCount = 0;

          let deletedTacHeaderCount = 0;

          let deletedTacBoxCount = 0;

          let deletedTacFractionMapCount = 0;

          let deletedHeaderClosedTempCount = 0;

          let deletedHeaderBoxClosedCount = 0;

          // #################################################
          //
          // PART 1
          // REAL PALLET DATA
          //
          // Pallet
          //   ↓
          // HeaderIssue
          //   ↓
          // MapHeaderIssueFraction
          //   ↓
          // Box
          //   ↓
          // HeaderIssue
          //
          // #################################################

          // =================================================
          // 1. SEARCH HEADER ISSUE BY PALLET ID
          // =================================================

          const headIds = [];

          let lastHeadId = 0;

          while (true) {
            const headerChunk = await tx.headerIssue.findMany({
              where: {
                palletId: palletIdInt,

                id: {
                  gt: lastHeadId,
                },
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,

              select: {
                id: true,
              },
            });

            if (headerChunk.length === 0) {
              break;
            }

            for (const header of headerChunk) {
              headIds.push(Number(header.id));
            }

            lastHeadId = Number(headerChunk[headerChunk.length - 1].id);
          }

          // 2. PROCESS REAL HEADER ทีละ CHUNK

          for (let i = 0; i < headIds.length; i += CHUNK_SIZE) {
            const headIdChunk = headIds.slice(i, i + CHUNK_SIZE);

            // 2.1 SEARCH FRACTION MAP
            // เก็บ boxId ที่เป็น Box เศษไว้
            const fractionBoxIds = [];

            let lastFractionMapId = 0;

            while (true) {
              const fractionMapChunk = await tx.mapHeaderIssueFraction.findMany(
                {
                  where: {
                    headerId: {
                      in: headIdChunk,
                    },

                    id: {
                      gt: lastFractionMapId,
                    },
                  },

                  orderBy: {
                    id: "asc",
                  },

                  take: CHUNK_SIZE,

                  select: {
                    id: true,

                    headerId: true,

                    boxId: true,
                  },
                }
              );

              if (fractionMapChunk.length === 0) {
                break;
              }

              for (const map of fractionMapChunk) {
                fractionBoxIds.push(Number(map.boxId));
              }

              lastFractionMapId = Number(
                fractionMapChunk[fractionMapChunk.length - 1].id
              );
            }

            // 2.2 DELETE CLOSED TABLE
            // จำเป็นเพราะ FK เป็น NoAction

            const deleteHeaderBoxClosed = await tx.headerBoxClosed.deleteMany({
              where: {
                OR: [
                  {
                    palletId: palletIdInt,
                  },

                  {
                    headId: {
                      in: headIdChunk,
                    },
                  },
                ],
              },
            });

            deletedHeaderBoxClosedCount += Number(
              deleteHeaderBoxClosed.count || 0
            );

            const deleteHeaderClosedTemp = await tx.headerClosedTemp.deleteMany(
              {
                where: {
                  OR: [
                    {
                      palletId: palletIdInt,
                    },

                    {
                      headId: {
                        in: headIdChunk,
                      },
                    },
                  ],
                },
              }
            );

            deletedHeaderClosedTempCount += Number(
              deleteHeaderClosedTemp.count || 0
            );

            // 2.3 DELETE FRACTION MAP
            const deleteFractionMap =
              await tx.mapHeaderIssueFraction.deleteMany({
                where: {
                  headerId: {
                    in: headIdChunk,
                  },
                },
              });

            deletedFractionMapCount += Number(deleteFractionMap.count || 0);

            // 2.4 SEARCH BOX BY HEADER ID
            const boxIds = [];

            let lastBoxId = 0;

            while (true) {
              const boxChunk = await tx.box.findMany({
                where: {
                  headerId: {
                    in: headIdChunk,
                  },

                  id: {
                    gt: lastBoxId,
                  },
                },

                orderBy: {
                  id: "asc",
                },

                take: CHUNK_SIZE,

                select: {
                  id: true,

                  headerId: true,
                },
              });

              if (boxChunk.length === 0) {
                break;
              }

              for (const box of boxChunk) {
                boxIds.push(Number(box.id));
              }

              lastBoxId = Number(boxChunk[boxChunk.length - 1].id);
            }

            // 2.5 DELETE BOX
            for (
              let boxIndex = 0;
              boxIndex < boxIds.length;
              boxIndex += CHUNK_SIZE
            ) {
              const boxIdChunk = boxIds.slice(boxIndex, boxIndex + CHUNK_SIZE);

              const deleteBoxes = await tx.box.deleteMany({
                where: {
                  id: {
                    in: boxIdChunk,
                  },
                },
              });

              deletedBoxCount += Number(deleteBoxes.count || 0);
            }

            // 2.6 DELETE HEADER ISSUE

            const deleteHeaders = await tx.headerIssue.deleteMany({
              where: {
                id: {
                  in: headIdChunk,
                },

                palletId: palletIdInt,
              },
            });

            deletedHeaderCount += Number(deleteHeaders.count || 0);
          }

          // #################################################
          //
          // PART 2
          // TAC DATA
          //
          // palletId
          //   ↓
          // HeaderIssueTempTAC
          //   ↓
          // MapHeaderIssueFractionTAC
          //   ↓
          // BoxTAC
          //   ↓
          // HeaderIssueTempTAC
          //
          // #################################################

          // =================================================
          // 3. SEARCH HEADER TAC BY PALLET ID
          // =================================================

          const headTacIds = [];

          let lastHeadTacId = 0;

          while (true) {
            const tacHeaderChunk = await tx.headerIssueTempTAC.findMany({
              where: {
                palletId: palletIdInt,

                id: {
                  gt: lastHeadTacId,
                },
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,

              select: {
                id: true,
              },
            });

            if (tacHeaderChunk.length === 0) {
              break;
            }

            for (const headerTac of tacHeaderChunk) {
              headTacIds.push(Number(headerTac.id));
            }

            lastHeadTacId = Number(
              tacHeaderChunk[tacHeaderChunk.length - 1].id
            );
          }

          // 4. PROCESS TAC HEADER
          for (let i = 0; i < headTacIds.length; i += CHUNK_SIZE) {
            const headTacIdChunk = headTacIds.slice(i, i + CHUNK_SIZE);

            // 4.1 SEARCH MAP FRACTION TAC
            // เก็บ boxTacId ที่เป็น Box เศษ
            const fractionTacBoxIds = [];

            let lastTacMapId = 0;

            while (true) {
              const tacMapChunk = await tx.mapHeaderIssueFractionTAC.findMany({
                where: {
                  headerId: {
                    in: headTacIdChunk,
                  },

                  id: {
                    gt: lastTacMapId,
                  },
                },

                orderBy: {
                  id: "asc",
                },

                take: CHUNK_SIZE,

                select: {
                  id: true,

                  headerId: true,

                  boxId: true,
                },
              });

              if (tacMapChunk.length === 0) {
                break;
              }

              for (const tacMap of tacMapChunk) {
                fractionTacBoxIds.push(Number(tacMap.boxId));
              }

              lastTacMapId = Number(tacMapChunk[tacMapChunk.length - 1].id);
            }

            // 4.2 DELETE FRACTION MAP TAC
            const deleteTacFractionMap =
              await tx.mapHeaderIssueFractionTAC.deleteMany({
                where: {
                  headerId: {
                    in: headTacIdChunk,
                  },
                },
              });

            deletedTacFractionMapCount += Number(
              deleteTacFractionMap.count || 0
            );

            // 4.3 SEARCH BOX TAC
            const boxTacIds = [];

            let lastBoxTacId = 0;

            while (true) {
              const boxTacChunk = await tx.boxTAC.findMany({
                where: {
                  headerId: {
                    in: headTacIdChunk,
                  },

                  id: {
                    gt: lastBoxTacId,
                  },
                },

                orderBy: {
                  id: "asc",
                },

                take: CHUNK_SIZE,

                select: {
                  id: true,

                  headerId: true,
                },
              });

              if (boxTacChunk.length === 0) {
                break;
              }

              for (const boxTac of boxTacChunk) {
                boxTacIds.push(Number(boxTac.id));
              }

              lastBoxTacId = Number(boxTacChunk[boxTacChunk.length - 1].id);
            }

            // 4.4 DELETE BOX TAC
            for (
              let boxIndex = 0;
              boxIndex < boxTacIds.length;
              boxIndex += CHUNK_SIZE
            ) {
              const boxTacIdChunk = boxTacIds.slice(
                boxIndex,
                boxIndex + CHUNK_SIZE
              );

              const deleteBoxTac = await tx.boxTAC.deleteMany({
                where: {
                  id: {
                    in: boxTacIdChunk,
                  },
                },
              });

              deletedTacBoxCount += Number(deleteBoxTac.count || 0);
            }

            // 4.5 DELETE HEADER TAC
            const deleteTacHeader = await tx.headerIssueTempTAC.deleteMany({
              where: {
                id: {
                  in: headTacIdChunk,
                },

                palletId: palletIdInt,
              },
            });

            deletedTacHeaderCount += Number(deleteTacHeader.count || 0);
          }

          // 5. SAFETY CLEANUP CLOSED TABLE
          // เผื่อไม่มี HeaderIssue แต่มี Closed record
          const remainingHeaderClosedTemp =
            await tx.headerClosedTemp.deleteMany({
              where: {
                palletId: palletIdInt,
              },
            });

          deletedHeaderClosedTempCount += Number(
            remainingHeaderClosedTemp.count || 0
          );

          const remainingHeaderBoxClosed = await tx.headerBoxClosed.deleteMany({
            where: {
              palletId: palletIdInt,
            },
          });

          deletedHeaderBoxClosedCount += Number(
            remainingHeaderBoxClosed.count || 0
          );

          // 6. DELETE PALLET
          // ต้องเป็นตัวสุดท้าย
          const deletedPallet = await tx.pallet.delete({
            where: {
              id: palletIdInt,
            },

            select: {
              id: true,

              palletNoId: true,
            },
          });

          return {
            palletId: deletedPallet.id,

            palletNoId: deletedPallet.palletNoId,

            // REAL
            deletedHeaderCount: deletedHeaderCount,

            deletedBoxCount: deletedBoxCount,

            deletedFractionMapCount: deletedFractionMapCount,

            // TAC
            deletedTacHeaderCount: deletedTacHeaderCount,

            deletedTacBoxCount: deletedTacBoxCount,

            deletedTacFractionMapCount: deletedTacFractionMapCount,

            // CLOSED
            deletedHeaderClosedTempCount: deletedHeaderClosedTempCount,

            deletedHeaderBoxClosedCount: deletedHeaderBoxClosedCount,
          };
        },

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      return res.send({
        message: "delete_pallet_success",

        data: result,
      });
    } catch (e) {
      return res.status(500).send({
        error: e.message,
      });
    }
  },

  closedPallet: async (req, res) => {
    try {
      const { palletId } = req.body;

      const CHUNK_SIZE = 500;

      // =====================================================
      // VALIDATE
      // =====================================================

      if (palletId == null) {
        return res.status(400).send({
          message: "missing_required_fields",
        });
      }

      const palletIdInt = Number(palletId);

      if (!Number.isInteger(palletIdInt) || palletIdInt <= 0) {
        return res.status(400).send({
          message: "invalid_palletId",
        });
      }

      // =====================================================
      // TRANSACTION
      // =====================================================

      const result = await prisma.$transaction(
        async (tx) => {
          // #################################################
          //
          // 1. CHECK PALLET
          //
          // #################################################

          const pallet = await tx.pallet.findFirst({
            where: {
              id: palletIdInt,

              status: "use",
            },

            select: {
              id: true,

              palletNoId: true,

              userId: true,

              closedState: true,

              status: true,
            },
          });

          if (!pallet) {
            throw new Error("Pallet_notFound");
          }

          // =================================================
          // กัน Close ซ้ำ
          // =================================================

          if (
            String(pallet.closedState || "")
              .trim()
              .toLowerCase() === "closed"
          ) {
            throw new Error("Pallet_already_closed");
          }

          // #################################################
          //
          // 2. SEARCH HEADER ISSUE BY PALLET ID
          //
          // #################################################

          const headerIds = [];

          let lastHeaderId = 0;

          while (true) {
            const headerChunk = await tx.headerIssue.findMany({
              where: {
                palletId: palletIdInt,

                status: "use",

                id: {
                  gt: lastHeaderId,
                },
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,

              select: {
                id: true,
              },
            });

            if (headerChunk.length === 0) {
              break;
            }

            for (const header of headerChunk) {
              headerIds.push(Number(header.id));
            }

            lastHeaderId = Number(headerChunk[headerChunk.length - 1].id);
          }

          // =================================================
          // ต้องมี Header อย่างน้อย 1
          // =================================================

          if (headerIds.length === 0) {
            throw new Error("HeaderIssue_notFound");
          }

          // #################################################
          //
          // 3. SEARCH BOX ของทุก HEADER
          //
          // เก็บ:
          // {
          //   boxId,
          //   headId
          // }
          //
          // #################################################

          const boxRows = [];

          for (let i = 0; i < headerIds.length; i += CHUNK_SIZE) {
            const headerIdChunk = headerIds.slice(i, i + CHUNK_SIZE);

            let lastBoxId = 0;

            while (true) {
              const boxChunk = await tx.box.findMany({
                where: {
                  headerId: {
                    in: headerIdChunk,
                  },

                  status: "use",

                  id: {
                    gt: lastBoxId,
                  },
                },

                orderBy: {
                  id: "asc",
                },

                take: CHUNK_SIZE,

                select: {
                  id: true,

                  headerId: true,
                },
              });

              if (boxChunk.length === 0) {
                break;
              }

              for (const box of boxChunk) {
                boxRows.push({
                  boxId: Number(box.id),

                  headId: Number(box.headerId),
                });
              }

              lastBoxId = Number(boxChunk[boxChunk.length - 1].id);
            }
          }

          // #################################################
          //
          // 4. CREATE CLOSED NO
          //
          // FORMAT:
          //
          // YY + MONTH_CODE + DD + RUNNING 3 DIGIT
          //
          // Example:
          // 2026-10-05
          // 26X05003
          //
          // Month:
          // 1-9  = 1-9
          // 10   = X
          // 11   = Y
          // 12   = Z
          //
          // #################################################

          // =================================================
          // ใช้เวลา Thailand UTC+7
          // =================================================

          const now = new Date();

          const thailandNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);

          const year = thailandNow.getUTCFullYear();

          const month = thailandNow.getUTCMonth() + 1;

          const day = thailandNow.getUTCDate();

          const yearCode = String(year).slice(-2);

          let monthCode = String(month);

          if (month === 10) {
            monthCode = "X";
          } else if (month === 11) {
            monthCode = "Y";
          } else if (month === 12) {
            monthCode = "Z";
          }

          const dayCode = String(day).padStart(2, "0");

          // =================================================
          // Bangkok Day Range
          //
          // เอาไว้ Count HeaderClosed ของวันนั้น
          // =================================================

          const startOfThailandDay = new Date(
            Date.UTC(year, month - 1, day, 0, 0, 0, 0) - 7 * 60 * 60 * 1000
          );

          const endOfThailandDay = new Date(
            startOfThailandDay.getTime() + 24 * 60 * 60 * 1000
          );

          // =================================================
          // COUNT HEADER CLOSED วันนี้
          // =================================================

          const closedCountToday = await tx.headerClosed.count({
            where: {
              timeStmp: {
                gte: startOfThailandDay,

                lt: endOfThailandDay,
              },
            },
          });

          const runningNo = closedCountToday + 1;

          const runningCode = String(runningNo).padStart(3, "0");

          const closedNo = `${yearCode}${monthCode}${dayCode}${runningCode}`;

          // #################################################
          //
          // 5. CREATE HEADER CLOSED
          //
          // Pallet 1 ตัว = HeaderClosed 1 Record
          //
          // #################################################

          const headerClosed = await tx.headerClosed.create({
            data: {
              closedNo: closedNo,

              status: "use",
            },

            select: {
              id: true,

              closedNo: true,

              timeStmp: true,
            },
          });

          const headerClosedId = Number(headerClosed.id);

          // #################################################
          //
          // 6. CREATE HEADER BOX CLOSED
          //
          // headerClosedId = ตัวเดียวกันทั้งหมด
          // palletId       = ตัวเดียวกันทั้งหมด
          //
          // headId / boxId = ตามแต่ละ Box
          //
          // #################################################

          let createdHeaderBoxClosedCount = 0;

          for (let i = 0; i < boxRows.length; i += CHUNK_SIZE) {
            const boxChunk = boxRows.slice(i, i + CHUNK_SIZE);

            const data = boxChunk.map((row) => ({
              headerClosedId: headerClosedId,

              boxId: Number(row.boxId),

              headId: Number(row.headId),

              palletId: palletIdInt,

              // ใช้ User ของ Pallet
              userId: Number(pallet.userId),

              status: "use",
            }));

            const createResult = await tx.headerBoxClosed.createMany({
              data: data,
            });

            createdHeaderBoxClosedCount += Number(createResult.count || 0);
          }

          // #################################################
          //
          // 7. UPDATE HEADER ISSUE -> CLOSED
          //
          // ทำให้ครบทุก Header ของ Pallet
          //
          // #################################################

          let closedHeaderCount = 0;

          for (let i = 0; i < headerIds.length; i += CHUNK_SIZE) {
            const headerIdChunk = headerIds.slice(i, i + CHUNK_SIZE);

            const updateHeaders = await tx.headerIssue.updateMany({
              where: {
                id: {
                  in: headerIdChunk,
                },

                palletId: palletIdInt,
              },

              data: {
                closedState: "closed",
              },
            });

            closedHeaderCount += Number(updateHeaders.count || 0);
          }

          // #################################################
          //
          // 8. SEARCH TAC HEADER BY PALLET
          //
          // #################################################

          const tacHeaderIds = [];

          let lastTacHeaderId = 0;

          while (true) {
            const tacHeaderChunk = await tx.headerIssueTempTAC.findMany({
              where: {
                palletId: palletIdInt,

                id: {
                  gt: lastTacHeaderId,
                },
              },

              orderBy: {
                id: "asc",
              },

              take: CHUNK_SIZE,

              select: {
                id: true,
              },
            });

            if (tacHeaderChunk.length === 0) {
              break;
            }

            for (const tacHeader of tacHeaderChunk) {
              tacHeaderIds.push(Number(tacHeader.id));
            }

            lastTacHeaderId = Number(
              tacHeaderChunk[tacHeaderChunk.length - 1].id
            );
          }

          // #################################################
          //
          // 9. HARD DELETE TAC
          //
          // MapHeaderIssueFractionTAC
          //       ↓
          // BoxTAC
          //       ↓
          // HeaderIssueTempTAC
          //
          // #################################################

          let deletedTacMapCount = 0;

          let deletedTacBoxCount = 0;

          let deletedTacHeaderCount = 0;

          for (let i = 0; i < tacHeaderIds.length; i += CHUNK_SIZE) {
            const tacHeaderIdChunk = tacHeaderIds.slice(i, i + CHUNK_SIZE);

            // ===============================================
            // 9.1 DELETE MAP FRACTION TAC
            // ===============================================

            const deleteTacMap = await tx.mapHeaderIssueFractionTAC.deleteMany({
              where: {
                headerId: {
                  in: tacHeaderIdChunk,
                },
              },
            });

            deletedTacMapCount += Number(deleteTacMap.count || 0);

            // ===============================================
            // 9.2 DELETE BOX TAC
            // ===============================================

            const deleteTacBox = await tx.boxTAC.deleteMany({
              where: {
                headerId: {
                  in: tacHeaderIdChunk,
                },
              },
            });

            deletedTacBoxCount += Number(deleteTacBox.count || 0);

            // ===============================================
            // 9.3 DELETE HEADER TAC
            // ===============================================

            const deleteTacHeader = await tx.headerIssueTempTAC.deleteMany({
              where: {
                id: {
                  in: tacHeaderIdChunk,
                },

                palletId: palletIdInt,
              },
            });

            deletedTacHeaderCount += Number(deleteTacHeader.count || 0);
          }

          // #################################################
          //
          // 10. UPDATE PALLET -> CLOSED
          //
          // ต้องทำท้ายสุด
          //
          // #################################################

          const updatedPallet = await tx.pallet.update({
            where: {
              id: palletIdInt,
            },

            data: {
              closedState: "closed",
            },

            select: {
              id: true,

              palletNoId: true,

              closedState: true,

              mapAreaRackId: true,

              userId: true,
            },
          });

          return {
            palletId: updatedPallet.id,

            palletNoId: updatedPallet.palletNoId,

            closedState: updatedPallet.closedState,

            headerClosedId: headerClosedId,

            closedNo: headerClosed.closedNo,

            totalHeader: headerIds.length,

            totalBox: boxRows.length,

            closedHeaderCount: closedHeaderCount,

            createdHeaderBoxClosedCount: createdHeaderBoxClosedCount,

            deletedTacHeaderCount: deletedTacHeaderCount,

            deletedTacBoxCount: deletedTacBoxCount,

            deletedTacMapCount: deletedTacMapCount,
          };
        },

        {
          isolationLevel: "Serializable",

          maxWait: 10000,

          timeout: 120000,
        }
      );

      // ✅ ส่งสัญญาณไปให้ทุก client รู้ว่ามีการเปลี่ยนแปลง
      if (global.io) {
        global.io.emit("palletLabel:changed", {
          type: "palletLabelChange",
          ...result,
        });
      }

      return res.send({
        message: "closed_pallet_success",

        data: result,
      });
    } catch (e) {
      if (e.message === "Pallet_notFound") {
        return res.status(404).send({
          message: "Pallet_notFound",
        });
      }

      if (e.message === "Pallet_already_closed") {
        return res.status(400).send({
          message: "Pallet_already_closed",
        });
      }

      if (e.message === "HeaderIssue_notFound") {
        return res.status(400).send({
          message: "HeaderIssue_notFound",
        });
      }

      return res.status(500).send({
        error: e.message,
      });
    }
  },
};
