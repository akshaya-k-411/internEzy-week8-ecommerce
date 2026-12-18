
import { useEffect, useState } from "react";
import "./App.css";
import { supabase } from "./supabase";
import Auth from "./Auth";
import MyOrders from "./MyOrders";
import Admin from "./Admin";

function App() {
  const [products, setProducts] = useState([]);
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  const [showAuth, setShowAuth] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cart, setCart] = useState([]);
  const [showCart, setShowCart] = useState(false);
  const [showOrders, setShowOrders] = useState(false);

  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortOrder, setSortOrder] = useState("default");

  useEffect(() => {
    loadProducts();

    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      loadCart(user.id);
      checkAdminAccess(user.id);
    } else {
      setCart([]);
      setIsAdmin(false);
      setShowAdmin(false);
    }
  }, [user]);

  async function checkAdminAccess(userId) {
    const { data, error } = await supabase
      .from("admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("Admin check error:", error.message);
      setIsAdmin(false);
      return;
    }

    setIsAdmin(!!data);
  }

  async function loadProducts() {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("id");

    if (error) {
      console.error(error.message);
    } else {
      setProducts(data || []);
    }

    setLoading(false);
  }

  async function loadCart(userId = user?.id) {
    if (!userId) return;

    const { data, error } = await supabase
      .from("cart_items")
      .select("id, product_id, quantity")
      .eq("user_id", userId);

    if (error) {
      console.error("Cart error:", error.message);
      return;
    }

    setCart(data || []);
  }

  async function addToCart(product) {
    if (!user) {
      setShowAuth(true);
      return;
    }

    const existingItem = cart.find(
      (item) => item.product_id === product.id
    );

    if (existingItem) {
      if (existingItem.quantity >= product.stock) {
        alert("Maximum available stock reached!");
        return;
      }

      const { error } = await supabase
        .from("cart_items")
        .update({ quantity: existingItem.quantity + 1 })
        .eq("id", existingItem.id);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase
        .from("cart_items")
        .insert({
          user_id: user.id,
          product_id: product.id,
          quantity: 1,
        });

      if (error) {
        alert(error.message);
        return;
      }
    }

    await loadCart();
    alert("Product added to cart!");
  }

  async function removeFromCart(itemId) {
    const { error } = await supabase
      .from("cart_items")
      .delete()
      .eq("id", itemId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadCart();
  }

  async function handleCheckout() {
    if (!user) {
      setShowAuth(true);
      return;
    }

    if (cart.length === 0) {
      alert("Your cart is empty!");
      return;
    }

    const orderProducts = cart.map((item) => {
      const product = products.find(
        (p) => p.id === item.product_id
      );

      return { item, product };
    });

    const invalidItem = orderProducts.find(
      ({ item, product }) =>
        !product || product.stock < item.quantity
    );

    if (invalidItem) {
      alert(
        "Some products are unavailable or have insufficient stock. Please check your cart."
      );
      await loadProducts();
      return;
    }

    const total = orderProducts.reduce(
      (sum, { item, product }) =>
        sum + Number(product.price) * item.quantity,
      0
    );

    setCheckingOut(true);

    try {
      const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert({
          user_id: user.id,
          total_amount: total,
          status: "placed",
        })
        .select("id")
        .single();

      if (orderError) throw orderError;

      const orderItems = orderProducts.map(({ item, product }) => ({
        order_id: order.id,
        product_id: product.id,
        product_name: product.name,
        quantity: item.quantity,
        unit_price: Number(product.price),
      }));

      const { error: itemsError } = await supabase
        .from("order_items")
        .insert(orderItems);

      if (itemsError) throw itemsError;

      const { error: cartError } = await supabase
        .from("cart_items")
        .delete()
        .eq("user_id", user.id);

      if (cartError) throw cartError;

      setCart([]);
      setShowCart(false);

      alert(
        `Order placed successfully! Your Order ID is ${order.id}`
      );
    } catch (error) {
      console.error("Checkout error:", error);
      alert("Checkout failed: " + error.message);
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
    setShowOrders(false);
    setShowAdmin(false);
  }

  const cartTotal = cart.reduce((total, item) => {
    const product = products.find(
      (p) => p.id === item.product_id
    );

    return total + (product ? Number(product.price) * item.quantity : 0);
  }, 0);

  const filteredProducts = products.filter((product) => {
    const search = searchTerm.toLowerCase();

    const matchesSearch =
      product.name?.toLowerCase().includes(search) ||
      product.description?.toLowerCase().includes(search);

    const matchesCategory =
      selectedCategory === "all" ||
      String(product.category_id) === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortOrder === "low") {
      return Number(a.price) - Number(b.price);
    }

    if (sortOrder === "high") {
      return Number(b.price) - Number(a.price);
    }

    return 0;
  });

  if (showAdmin && user && isAdmin) {
    return (
      <Admin
        user={user}
        onClose={() => {
          setShowAdmin(false);
          loadProducts();
        }}
      />
    );
  }

  return (
    <div className="app">
      <nav className="navbar">
        <a href="#home" className="logo">
          Shop<span>Sphere</span>
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#products">Products</a>
        </div>

        <div className="nav-actions">
          <button
            className="cart-btn"
            onClick={() => setShowCart(!showCart)}
          >
            Cart ({cart.reduce((sum, item) => sum + item.quantity, 0)})
          </button>

          {user && (
            <button
              className="login-btn"
              onClick={() => setShowOrders(true)}
            >
              My Orders
            </button>
          )}

          {user && isAdmin && (
            <button
              className="login-btn"
              onClick={() => setShowAdmin(true)}
            >
              Admin Dashboard
            </button>
          )}

          {user ? (
            <button className="login-btn" onClick={handleLogout}>
              Logout
            </button>
          ) : (
            <button
              className="login-btn"
              onClick={() => setShowAuth(true)}
            >
              Login
            </button>
          )}
        </div>
      </nav>

      <section className="hero" id="home">
        <div className="hero-content">
          <p className="hero-tag">WELCOME TO SHOPSPHERE</p>

          <h1>
            Discover Your
            <br />
            <span>Perfect Style</span>
          </h1>

          <p className="hero-description">
            Explore quality products and enjoy a simple shopping experience.
          </p>

          <a href="#products" className="shop-btn">
            Explore Products
          </a>
        </div>
      </section>

      <section className="products-section" id="products">
        <div className="section-heading">
          <p>OUR COLLECTION</p>
          <h2>Featured Products</h2>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: "15px",
            flexWrap: "wrap",
            margin: "25px auto 35px",
            maxWidth: "1050px",
            padding: "0 15px",
          }}
        >
          <input
            type="text"
            placeholder="🔍 Search products..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              flex: "1",
              minWidth: "220px",
              padding: "14px 18px",
              borderRadius: "10px",
              border: "1px solid #ccc",
              fontSize: "15px",
              outline: "none",
            }}
          />

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{
              minWidth: "190px",
              padding: "14px 18px",
              borderRadius: "10px",
              border: "1px solid #ccc",
              fontSize: "15px",
              background: "white",
              cursor: "pointer",
            }}
          >
            <option value="all">All Categories</option>
            <option value="1">Electronics</option>
            <option value="2">Fashion</option>
            <option value="3">Accessories</option>
            <option value="4">Home & Living</option>
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            style={{
              minWidth: "190px",
              padding: "14px 18px",
              borderRadius: "10px",
              border: "1px solid #ccc",
              fontSize: "15px",
              background: "white",
              cursor: "pointer",
            }}
          >
            <option value="default">Default Sorting</option>
            <option value="low">Price: Low to High</option>
            <option value="high">Price: High to Low</option>
          </select>
        </div>

        <p style={{ textAlign: "center", marginBottom: "20px" }}>
          Showing {sortedProducts.length} of {products.length} products
        </p>

        {loading ? (
          <p className="status-message">Loading products...</p>
        ) : sortedProducts.length === 0 ? (
          <p className="status-message">
            No products found. Try another search or category.
          </p>
        ) : (
          <div className="products-grid">
            {sortedProducts.map((product) => (
              <div
                className="product-card"
                key={product.id}
                onClick={() => setSelectedProduct(product)}
              >
                <div className="product-image">
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} />
                  ) : (
                    <div className="image-placeholder">🛍️</div>
                  )}
                </div>

                <div className="product-info">
                  <h3>{product.name}</h3>

                  <p className="product-description">
                    {product.description}
                  </p>

                  <div className="product-bottom">
                    <span className="product-price">
                      ₹{Number(product.price).toLocaleString("en-IN")}
                    </span>

                    <span className="stock">
                      {product.stock > 0 ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>

                  <button
                    className="add-cart-btn"
                    disabled={product.stock <= 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      addToCart(product);
                    }}
                  >
                    Add to Cart
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {selectedProduct && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="product-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedProduct(null)}
            >
              ×
            </button>

            {selectedProduct.image_url && (
              <img
                src={selectedProduct.image_url}
                alt={selectedProduct.name}
              />
            )}

            <h2>{selectedProduct.name}</h2>
            <p>{selectedProduct.description}</p>

            <h3>
              ₹{Number(selectedProduct.price).toLocaleString("en-IN")}
            </h3>

            <p>Available stock: {selectedProduct.stock}</p>

            <button
              className="add-cart-btn"
              disabled={selectedProduct.stock <= 0}
              onClick={() => addToCart(selectedProduct)}
            >
              Add to Cart
            </button>
          </div>
        </div>
      )}

      {showCart && (
        <div
          className="modal-overlay"
          onClick={() => setShowCart(false)}
        >
          <div
            className="cart-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowCart(false)}
            >
              ×
            </button>

            <h2>My Shopping Cart</h2>

            {!user ? (
              <p>Please login to view your cart.</p>
            ) : cart.length === 0 ? (
              <p>Your cart is empty.</p>
            ) : (
              <>
                {cart.map((item) => {
                  const product = products.find(
                    (p) => p.id === item.product_id
                  );

                  if (!product) return null;

                  return (
                    <div className="cart-item" key={item.id}>
                      <div>
                        <h3>{product.name}</h3>
                        <p>
                          ₹{Number(product.price).toLocaleString("en-IN")} ×{" "}
                          {item.quantity}
                        </p>
                      </div>

                      <button
                        className="remove-btn"
                        onClick={() => removeFromCart(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}

                <h3 className="cart-total">
                  Total: ₹{cartTotal.toLocaleString("en-IN")}
                </h3>

                <button
                  className="add-cart-btn checkout-btn"
                  disabled={checkingOut}
                  onClick={handleCheckout}
                >
                  {checkingOut ? "Processing..." : "Proceed to Pay"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showOrders && user && (
        <MyOrders
          user={user}
          onClose={() => setShowOrders(false)}
        />
      )}

      <footer className="footer">
        <h2>
          Shop<span>Sphere</span>
        </h2>
        <p>Discover more. Shop better.</p>
        <p>© 2026 ShopSphere. All rights reserved.</p>
      </footer>

      {showAuth && (
        <Auth
          onClose={() => setShowAuth(false)}
          onSuccess={() => setShowAuth(false)}
        />
      )}
    </div>
  );
}

export default App;
