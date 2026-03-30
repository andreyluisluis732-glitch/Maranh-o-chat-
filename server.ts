import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
      credentials: true
    },
    transports: ["websocket", "polling"],
    allowEIO3: true // For compatibility if needed
  });

  const PORT = 3000;

  // Pairing logic: Map of location -> array of socket IDs
  const waitingUsersByLocation = new Map<string, string[]>();
  const pairs = new Map<string, string>();
  const onlineUsers = new Map<string, { id: string, location: string }>();

  const broadcastUserList = () => {
    const users = Array.from(onlineUsers.values()).map(user => {
      let status: 'online' | 'waiting' | 'busy' = 'online';
      
      if (pairs.has(user.id)) {
        status = 'busy';
      } else {
        // Check if user is in any waiting queue
        for (const queue of waitingUsersByLocation.values()) {
          if (queue.includes(user.id)) {
            status = 'waiting';
            break;
          }
        }
      }
      
      return { ...user, status };
    });
    io.emit("user-list", users);
  };

  io.on("connection", (socket) => {
    try {
      console.log("User connected:", socket.id);
      onlineUsers.set(socket.id, { id: socket.id, location: "Localizando..." });
      broadcastUserList();

      socket.on("error", (err) => {
        console.error("Socket error for ID " + socket.id + ":", err);
      });

    socket.on("join-queue", (location = "Global") => {
      console.log(`User ${socket.id} joining queue for location: ${location}`);
      onlineUsers.set(socket.id, { id: socket.id, location });
      broadcastUserList();
      
      // Remove from any existing queues first
      waitingUsersByLocation.forEach((users, loc) => {
        waitingUsersByLocation.set(loc, users.filter(id => id !== socket.id));
      });

      const queue = waitingUsersByLocation.get(location) || [];
      
      if (queue.length > 0) {
        const partnerId = queue.shift()!;
        waitingUsersByLocation.set(location, queue);
        
        pairs.set(socket.id, partnerId);
        pairs.set(partnerId, socket.id);

        io.to(socket.id).emit("paired", { partnerId, initiator: true });
        io.to(partnerId).emit("paired", { partnerId: socket.id, initiator: false });
        console.log(`Paired ${socket.id} with ${partnerId} in ${location}`);
        broadcastUserList();
      } else {
        waitingUsersByLocation.set(location, [socket.id]);
        socket.emit("waiting");
      }
    });

    socket.on("signal", ({ to, signal }) => {
      io.to(to).emit("signal", { from: socket.id, signal });
    });

    socket.on("message", (message) => {
      const partnerId = pairs.get(socket.id);
      if (partnerId) {
        io.to(partnerId).emit("message", { from: socket.id, text: message });
      }
    });

    socket.on("next", () => {
      console.log(`User ${socket.id} requested next`);
      handleDisconnect(socket.id);
      
      // Automatically re-join queue with the same location
      const user = onlineUsers.get(socket.id);
      if (user) {
        socket.emit("reset"); // Tell client to clear messages
        
        const location = user.location || "Global";
        const queue = waitingUsersByLocation.get(location) || [];
        
        if (queue.length > 0) {
          const partnerId = queue.shift()!;
          waitingUsersByLocation.set(location, queue);
          
          pairs.set(socket.id, partnerId);
          pairs.set(partnerId, socket.id);

          io.to(socket.id).emit("paired", { partnerId, initiator: true });
          io.to(partnerId).emit("paired", { partnerId: socket.id, initiator: false });
          console.log(`Re-paired ${socket.id} with ${partnerId} in ${location}`);
          broadcastUserList();
        } else {
          waitingUsersByLocation.set(location, [socket.id]);
          socket.emit("waiting");
          broadcastUserList();
        }
      }
    });

    const handleDisconnect = (id: string) => {
      waitingUsersByLocation.forEach((users, loc) => {
        waitingUsersByLocation.set(loc, users.filter(uid => uid !== id));
      });
      
      const partnerId = pairs.get(id);
      if (partnerId) {
        io.to(partnerId).emit("partner-disconnected");
        pairs.delete(id);
        pairs.delete(partnerId);
        broadcastUserList();
      }
    };

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      onlineUsers.delete(socket.id);
      broadcastUserList();
      handleDisconnect(socket.id);
    });
    } catch (err) {
      console.error("Error in connection handler:", err);
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
