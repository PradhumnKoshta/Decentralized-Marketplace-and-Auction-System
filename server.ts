import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import rateLimit from "express-rate-limit";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Fix: Trust proxy for accurate IP identification behind Cloud Run/Nginx
  app.set('trust proxy', 1);

  app.use(express.json());

  // DDoS Protection: Rate Limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    message: "Too many requests from this IP, please try again later.",
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    // Disable validation checks for proxy headers as we've set trust proxy
    validate: { xForwardedForHeader: false },
  });
  app.use("/api/", limiter);

  // Anti-Spam: Track bid frequency per wallet (simplified)
  const bidHistory: Record<string, number[]> = {};
  
  // Mock database for off-chain metadata
  const listings = [
    {
      id: 1,
      title: "Cyberpunk Neon Cityscape",
      description: "A high-quality digital painting of a futuristic neon city.",
      price: "0.5",
      seller: "0x1234...5678",
      image: "https://picsum.photos/seed/cyberpunk/800/600",
      type: "marketplace"
    },
    {
      id: 2,
      title: "Ethereal Forest Spirit",
      description: "A mystical forest spirit captured in a digital canvas.",
      price: "1.2",
      seller: "0x8765...4321",
      image: "https://picsum.photos/seed/forest/800/600",
      type: "marketplace"
    },
    {
      id: 3,
      title: "Abstract Geometric Flow",
      description: "Mathematical beauty expressed through geometric shapes.",
      price: "0.8",
      seller: "0xabcd...efgh",
      image: "https://picsum.photos/seed/abstract/800/600",
      type: "auction",
      highestBid: "0.9",
      endTime: Date.now() + 1000 * 60 * 60 * 24 // 24 hours from now
    }
  ];

  // API routes
  app.get("/api/listings", (req, res) => {
    res.json(listings);
  });

  app.patch("/api/listings/:id", (req, res) => {
    const { id } = req.params;
    const index = listings.findIndex(l => l.id === parseInt(id));
    if (index === -1) return res.status(404).json({ error: "Listing not found" });

    listings[index] = { ...listings[index], ...req.body };
    res.json(listings[index]);
  });

  app.post("/api/listings", (req, res) => {
    const { seller, type } = req.body;
    
    // Simple anti-spam for listings
    if (seller) {
      const now = Date.now();
      if (!bidHistory[seller]) bidHistory[seller] = [];
      const userListings = bidHistory[seller].filter(t => now - t < 60000); // last minute
      if (userListings.length > 5) {
        console.warn(`Suspicious activity: Too many listings from ${seller}`);
        return res.status(429).json({ error: "Too many listings. Please wait." });
      }
      bidHistory[seller].push(now);
    }

    const newListing = { ...req.body, id: listings.length + 1 };
    listings.push(newListing);
    res.status(201).json(newListing);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
