
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

function MyOrders({ user, onClose }) {
  const [orders, setOrders] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchOrders() {
      const { data, error } = await supabase
        .from("orders")
        .select("id, total_amount, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        alert(error.message);
        setLoading(false);
        return;
      }

      setOrders(data || []);

      if (data?.length) {
        const orderIds = data.map((order) => order.id);

        const { data: orderItems, error: itemError } =
          await supabase
            .from("order_items")
            .select("*")
            .in("order_id", orderIds);

        if (itemError) {
          alert(itemError.message);
        } else {
          setItems(orderItems || []);
        }
      }

      setLoading(false);
    }

    fetchOrders();
  }, [user.id]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="cart-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>

        <h2>My Orders</h2>

        {loading ? (
          <p>Loading your orders...</p>
        ) : orders.length === 0 ? (
          <p>You haven't placed any orders yet.</p>
        ) : (
          orders.map((order) => (
            <div className="cart-item" key={order.id}>
              <div>
                <h3>Order #{order.id}</h3>

                {items
                  .filter((item) => item.order_id === order.id)
                  .map((item) => (
                    <p key={item.id}>
                      {item.product_name} × {item.quantity}
                    </p>
                  ))}

                <p>
                  Total: ₹{Number(order.total_amount).toLocaleString("en-IN")}
                </p>

                <p>Status: {order.status}</p>

                <p>
                  {new Date(order.created_at).toLocaleDateString("en-IN")}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default MyOrders;
