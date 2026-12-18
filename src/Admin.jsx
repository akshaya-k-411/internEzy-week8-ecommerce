
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

function Admin({ user, onClose }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [message, setMessage] = useState("");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [categoryId, setCategoryId] = useState("1");
  const [imageUrl, setImageUrl] = useState("");
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
    const { data, error } = await supabase
      .from("admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !data) {
      setMessage("You don't have admin access.");
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    await Promise.all([fetchProducts(), fetchOrders()]);
    setLoading(false);
  }

  async function fetchProducts() {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("id");

    if (!error) setProducts(data || []);
    else setMessage(error.message);
  }

  async function fetchOrders() {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error) setOrders(data || []);
    else setMessage(error.message);
  }

  function resetForm() {
    setName("");
    setDescription("");
    setPrice("");
    setStock("");
    setCategoryId("1");
    setImageUrl("");
    setEditingId(null);
  }

  async function saveProduct(e) {
    e.preventDefault();

    const product = {
      name,
      description,
      price: Number(price),
      stock: Number(stock),
      category_id: Number(categoryId),
      image_url: imageUrl
    };

    const { error } = editingId
      ? await supabase.from("products").update(product).eq("id", editingId)
      : await supabase.from("products").insert(product);

    if (error) {
      alert(error.message);
      return;
    }

    alert(editingId ? "Product updated!" : "Product added!");
    resetForm();
    fetchProducts();
  }

  function editProduct(product) {
    setEditingId(product.id);
    setName(product.name);
    setDescription(product.description || "");
    setPrice(String(product.price));
    setStock(String(product.stock));
    setCategoryId(String(product.category_id));
    setImageUrl(product.image_url || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteProduct(id) {
    if (!window.confirm("Delete this product?")) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    alert("Product deleted!");
    fetchProducts();
  }

  async function updateStatus(id, status) {
    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    fetchOrders();
  }

  if (loading) return <div className="admin-page">Loading admin...</div>;

  if (!isAdmin) {
    return (
      <div className="admin-page">
        <button onClick={onClose}>Close</button>
        <h2>Access Denied</h2>
        <p>{message}</p>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <div className="admin-header">
        <div>
          <h1>ShopSphere Admin</h1>
          <p>Manage products and customer orders</p>
        </div>
        <button onClick={onClose}>Close</button>
      </div>

      <section className="admin-section">
        <h2>{editingId ? "Edit Product" : "Add New Product"}</h2>

        <form onSubmit={saveProduct} className="admin-form">
          <input placeholder="Product name" value={name}
            onChange={e => setName(e.target.value)} required />

          <textarea placeholder="Description" value={description}
            onChange={e => setDescription(e.target.value)} />

          <input type="number" placeholder="Price" min="0.01" step="0.01"
            value={price} onChange={e => setPrice(e.target.value)} required />

          <input type="number" placeholder="Stock" min="0"
            value={stock} onChange={e => setStock(e.target.value)} required />

          <select value={categoryId} onChange={e => setCategoryId(e.target.value)}>
            <option value="1">Electronics</option>
            <option value="2">Fashion</option>
            <option value="3">Accessories</option>
            <option value="4">Home & Living</option>
          </select>

          <input placeholder="Image URL" value={imageUrl}
            onChange={e => setImageUrl(e.target.value)} />

          <button type="submit">{editingId ? "Update Product" : "Add Product"}</button>

          {editingId && (
            <button type="button" onClick={resetForm}>Cancel Edit</button>
          )}
        </form>
      </section>

      <section className="admin-section">
        <h2>Products ({products.length})</h2>

        {products.map(product => (
          <div className="admin-item" key={product.id}>
            <div>
              <strong>{product.name}</strong>
              <p>₹{product.price} · Stock: {product.stock}</p>
            </div>
            <button onClick={() => editProduct(product)}>Edit</button>
            <button onClick={() => deleteProduct(product.id)}>Delete</button>
          </div>
        ))}
      </section>

      <section className="admin-section">
        <h2>Customer Orders ({orders.length})</h2>

        {orders.map(order => (
          <div className="admin-item" key={order.id}>
            <div>
              <strong>Order #{order.id}</strong>
              <p>Total: ₹{order.total_amount}</p>
              <p>User ID: {order.user_id}</p>
              <p>Status: {order.status}</p>
            </div>

            <select value={order.status}
              onChange={e => updateStatus(order.id, e.target.value)}>
              <option value="placed">Placed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        ))}
      </section>
    </div>
  );
}

export default Admin;
